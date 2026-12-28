// Runs on a schedule (see supabase/cron.sql): records new replies, then sends approved emails that are due.
// Without Gmail secrets it is a dry run: nothing is claimed or sent.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { plainText, rawMessage, senderAddress } from "../_shared/gmail.ts";
import { classify, stripQuoted } from "../_shared/intent.ts";

const env = (name: string) => Deno.env.get(name) ?? "";
const gmail = () => env("GMAIL_API_URL") || "https://gmail.googleapis.com/gmail/v1/users/me";

async function gmailToken() {
  const res = await fetch(env("GOOGLE_TOKEN_URL") || "https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      refresh_token: env("GMAIL_REFRESH_TOKEN"),
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Google sign-in failed (${res.status})`);
  return (await res.json()).access_token as string;
}

async function api(token: string, path: string, body?: unknown) {
  const res = await fetch(gmail() + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Gmail request failed (${res.status})`);
  return res.json();
}

async function checkReplies(db: SupabaseClient, token: string) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await db.from("messages").select("lead_id, thread_id, leads(email)")
    .eq("status", "sent").not("thread_id", "is", null).gte("sent_at", since)
    .order("sent_at", { ascending: false }).limit(50);
  const threads = new Map((data ?? []).map((m) => [m.thread_id as string, m]));
  let found = 0;
  for (const [threadId, sent] of threads) {
    const address = (sent.leads as unknown as { email: string | null })?.email?.toLowerCase();
    const thread = await api(token, `/threads/${threadId}?format=full`);
    for (const message of thread.messages ?? []) {
      const headers: { name: string; value: string }[] = message.payload?.headers ?? [];
      const header = (name: string) => headers.find((h) => h.name.toLowerCase() === name)?.value ?? "";
      if (!address || senderAddress(header("from")) !== address) continue;
      const body = stripQuoted(plainText(message.payload) || message.snippet || "");
      // provider_id is unique, so a reply already stored is rejected and not counted.
      const { error } = await db.from("messages").insert({
        lead_id: sent.lead_id, channel: "email", direction: "inbound", status: "received",
        subject: header("subject"), body, intent: classify(body),
        thread_id: threadId, provider_id: message.id,
      });
      if (!error) found++;
    }
  }
  return found;
}

Deno.serve(async (req) => {
  const secret = env("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

  if (!env("GMAIL_REFRESH_TOKEN")) {
    const { count } = await db.from("messages").select("id", { count: "exact", head: true })
      .eq("channel", "email").eq("status", "approved").lte("scheduled_at", new Date().toISOString());
    return Response.json({ dryRun: true, due: count ?? 0 });
  }

  const token = await gmailToken(); // before claiming, so a sign-in error strands nothing
  // Replies first, so a reply stops the next follow-up.
  let replies = 0;
  try {
    replies = await checkReplies(db, token);
  } catch (e) {
    return Response.json({ error: `Could not check replies, so nothing was sent: ${e}` }, { status: 502 });
  }

  const { data: profile } = await db.from("business_profile").select("postal_address").single();
  if (!profile?.postal_address) {
    return Response.json({ error: "Add a postal address to the business profile", replies }, { status: 400 });
  }
  const dailyLimit = Number(env("DAILY_SEND_LIMIT") || 20);
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await db.from("messages").select("id", { count: "exact", head: true }).gte("sent_at", since);
  const { data: due, error } = await db.rpc("claim_due_emails", { max_count: Math.min(5, dailyLimit - (count ?? 0)) });
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const footer = `\n\n--\n${profile.postal_address}\nPrefer no further emails? Reply "unsubscribe".`;
  let sent = 0;
  for (const m of due ?? []) {
    try {
      const result = await api(token, "/messages/send", {
        raw: rawMessage(m.email, m.subject, m.body + footer),
        ...(m.thread_id ? { threadId: m.thread_id } : {}),
      });
      await db.from("messages").update({ status: "sent", sent_at: new Date().toISOString(), thread_id: result.threadId }).eq("id", m.id);
      await db.from("leads").update({ status: "contacted" }).eq("id", m.lead_id).in("status", ["new", "qualified"]);
      sent++;
    } catch (e) {
      // Not retried automatically: a retry could send the same email twice.
      await db.from("messages").update({ status: "failed", error: String(e) }).eq("id", m.id);
    }
  }
  return Response.json({ sent, replies, claimed: due?.length ?? 0 });
});
