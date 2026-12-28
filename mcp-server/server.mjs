// OutreachOS MCP server: lets Claude Code work with the app's data.
// It has no tool that approves a message. It only hands out mail the owner approved.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { classify, stripQuoted } from "../supabase/functions/_shared/intent.ts";

try {
  process.loadEnvFile(new URL("../.env.local", import.meta.url));
} catch {
  // Variables may already be in the environment.
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local");
const db = createClient(url, key, { auth: { persistSession: false } });

const server = new McpServer({ name: "outreachos", version: "1.0.0" });
const id = z.string().uuid();
const link = z.string().regex(/^https?:\/\//, "must be an http(s) URL");

function tool(name, description, schema, run) {
  server.registerTool(name, { description, inputSchema: schema }, async (args) => {
    try {
      return { content: [{ type: "text", text: JSON.stringify(await run(args)) }] };
    } catch (e) {
      return { isError: true, content: [{ type: "text", text: e.message }] };
    }
  });
}
async function q(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

tool("get_business_profile", "The business profile and knowledge base.", {}, async () => ({
  profile: await q(db.from("business_profile").select("*").single()),
  knowledge: await q(db.from("knowledge_items").select("kind,title,content")),
}));

tool("create_campaign", "Create an outreach campaign.", {
  name: z.string().min(1), industry: z.string(), location: z.string(), lead_target: z.number().int().positive().default(15),
}, (a) => q(db.from("campaigns").insert(a).select().single()));

tool("list_campaigns", "All campaigns with their status and budget.", {}, () => q(db.from("campaigns").select("*")));

tool("save_lead", "Add a discovered business. Only include contact details that were actually published.", {
  campaign_id: id, business_name: z.string().min(1), city: z.string().optional(), website: link.optional(),
  contact_name: z.string().optional(), email: z.string().email().optional(), phone: z.string().optional(),
  whatsapp: z.string().optional(), rating: z.number().min(0).max(5).optional(), review_count: z.number().int().optional(),
}, async (a) => {
  if (a.email) {
    const blocked = await q(db.from("suppressions").select("email").eq("email", a.email.toLowerCase()));
    if (blocked.length) throw new Error("This address is on the do-not-contact list.");
  }
  return q(db.from("leads").insert(a).select("id,business_name").single());
});

tool("save_research", "Store website research. Every finding needs a source URL and is observed or potential.", {
  lead_id: id, description: z.string(), pain_points: z.string().default(""),
  findings: z.array(z.object({ statement: z.string().min(1), kind: z.enum(["observed", "potential"]), source_url: link })),
}, ({ lead_id, ...research }) => q(db.from("leads").update(research).eq("id", lead_id).select("id").single()));

const points = (max) => z.number().int().min(0).max(max);
tool("score_lead", "Score a lead against the ideal customer profile.", {
  lead_id: id, industry: points(20), geography: points(10), size: points(10), opportunity: points(25),
  relevance: points(15), contact: points(10), decision_maker: points(10), recommended_service: z.string(),
}, async ({ lead_id, recommended_service, ...breakdown }) => {
  const score = Object.values(breakdown).reduce((a, b) => a + b, 0);
  await q(db.from("leads").update({ score, score_breakdown: breakdown, recommended_service }).eq("id", lead_id).select("id").single());
  const status = score >= 70 ? "qualified" : score >= 50 ? "new" : "rejected";
  await q(db.from("leads").update({ status }).eq("id", lead_id).in("status", ["new", "qualified", "rejected"]));
  return { score, status };
});

tool("list_leads", "Leads, best first. Filter by score or status.", {
  min_score: z.number().optional(), status: z.string().optional(), limit: z.number().int().max(500).default(100),
}, ({ min_score, status, limit }) => {
  let query = db.from("leads").select("*").order("score", { ascending: false, nullsFirst: false }).limit(limit);
  if (min_score !== undefined) query = query.gte("score", min_score);
  if (status) query = query.eq("status", status);
  return q(query);
});

tool("save_draft", "Save an outreach draft or a suggested reply for the owner to approve.", {
  lead_id: id, channel: z.enum(["email", "whatsapp", "call_script"]), body: z.string().min(1), subject: z.string().default(""),
  step: z.number().int().min(1).default(1), kind: z.enum(["sequence", "reply"]).default("sequence"),
}, async (a) => {
  if (a.kind === "sequence") {
    // Only an unapproved draft may be replaced.
    await q(db.from("messages").delete().eq("lead_id", a.lead_id).eq("channel", a.channel).eq("step", a.step)
      .eq("kind", "sequence").eq("direction", "outbound").in("status", ["draft", "cancelled"]));
  }
  return q(db.from("messages").insert(a).select("id,status").single());
});

tool("get_pending_replies", "Incoming replies from the last 14 days, with any answer already drafted.", {}, async () => {
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  return q(db.from("messages").select("lead_id,direction,kind,status,subject,body,intent,created_at,leads(business_name)")
    .or("direction.eq.inbound,kind.eq.reply").gte("created_at", since).order("created_at"));
});

tool("pause_campaign", "Pause scheduled outreach for a campaign.", { campaign_id: id },
  ({ campaign_id }) => q(db.from("campaigns").update({ status: "paused" }).eq("id", campaign_id).select("name,status").single()));

tool("get_campaign_analytics", "Lead, send and reply counts per campaign.", {}, async () => {
  const [campaigns, leads, messages] = await Promise.all([
    q(db.from("campaigns").select("id,name,status")), q(db.from("leads").select("id,campaign_id,score,status")),
    q(db.from("messages").select("lead_id,direction,status")),
  ]);
  return campaigns.map((c) => {
    const mine = leads.filter((l) => l.campaign_id === c.id);
    const ids = new Set(mine.map((l) => l.id));
    const msgs = messages.filter((m) => ids.has(m.lead_id));
    return { ...c, leads: mine.length, qualified: mine.filter((l) => l.score >= 70).length,
      sent: msgs.filter((m) => m.status === "sent").length, replies: msgs.filter((m) => m.direction === "inbound").length };
  });
});

tool("get_tasks", "Tasks the owner queued in the Command Center.", {},
  () => q(db.from("agent_tasks").select("*").eq("status", "queued").order("created_at")));

tool("update_task", "Report progress or the result of a queued task.", {
  task_id: id, status: z.enum(["running", "done", "failed"]), result: z.string().default(""),
}, async ({ task_id, ...change }) => {
  const from = change.status === "running" ? ["queued"] : ["queued", "running"];
  return q(db.from("agent_tasks").update(change).eq("id", task_id).in("status", from).select("id,status").single());
});

tool("log_agent_run", "Record agent activity for the live monitor. Pass run_id to finish an earlier run.", {
  run_id: id.optional(), agent: z.string(), operation: z.string(), status: z.enum(["running", "done", "failed"]),
  records: z.number().int().default(0), cost_usd: z.number().min(0).default(0), error: z.string().optional(),
}, ({ run_id, ...run }) => q((run_id ? db.from("agent_runs").update(run).eq("id", run_id) : db.from("agent_runs").insert(run)).select("id").single()));

tool("get_due_emails", "Claim approved emails that are due, to send with the Gmail connector. Each is returned only once: report every one with mark_sent or mark_failed.", {
  limit: z.number().int().min(1).max(10).default(5),
}, async ({ limit }) => {
  const { postal_address } = await q(db.from("business_profile").select("postal_address").single());
  if (!postal_address) throw new Error("Add a postal address to the Business Profile before sending.");
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count, error } = await db.from("messages").select("id", { count: "exact", head: true }).gte("sent_at", since);
  if (error) throw new Error(error.message);
  const allowed = Math.min(limit, Number(process.env.DAILY_SEND_LIMIT || 20) - count);
  const due = await q(db.rpc("claim_due_emails", { max_count: allowed }));
  const footer = `\n\n--\n${postal_address}\nPrefer no further emails? Reply "unsubscribe".`;
  return due.map((m) => ({ message_id: m.id, to: m.email, subject: m.subject, body: m.body + footer, thread_id: m.thread_id }));
});

tool("mark_sent", "Record that a claimed email was sent.", { message_id: id, thread_id: z.string().min(1) }, async ({ message_id, thread_id }) => {
  const message = await q(db.from("messages").update({ status: "sent", sent_at: new Date().toISOString(), thread_id })
    .eq("id", message_id).eq("status", "sending").select("lead_id").single());
  await q(db.from("leads").update({ status: "contacted" }).eq("id", message.lead_id).in("status", ["new", "qualified"]));
  return { ok: true };
});

tool("mark_failed", "Record that a claimed email could not be sent. It is not retried automatically.", { message_id: id, error: z.string() },
  ({ message_id, error }) => q(db.from("messages").update({ status: "failed", error }).eq("id", message_id).eq("status", "sending").select("id").single()));

tool("list_sent_threads", "Gmail threads to check for replies (sent in the last 30 days).", {}, async () => {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  return q(db.from("messages").select("lead_id,thread_id,leads(email,business_name)").eq("status", "sent").not("thread_id", "is", null).gte("sent_at", since));
});

tool("record_reply", "Store a reply found in Gmail. It is classified, and it stops follow-ups.", {
  lead_id: id, from: z.string().email(), subject: z.string().default(""), body: z.string().min(1),
  gmail_message_id: z.string().min(1), thread_id: z.string().min(1),
}, async (a) => {
  const lead = await q(db.from("leads").select("email").eq("id", a.lead_id).single());
  if (lead.email?.toLowerCase() !== a.from.toLowerCase()) throw new Error("The sender is not this lead.");
  const seen = await q(db.from("messages").select("id").eq("provider_id", a.gmail_message_id));
  if (seen.length) return { already_recorded: true };
  const body = stripQuoted(a.body) || a.body;
  const intent = classify(body);
  await q(db.from("messages").insert({ lead_id: a.lead_id, channel: "email", direction: "inbound", status: "received",
    subject: a.subject, body, intent, thread_id: a.thread_id, provider_id: a.gmail_message_id }).select("id").single());
  return { intent };
});

await server.connect(new StdioServerTransport());
