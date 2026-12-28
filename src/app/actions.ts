"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Lead, Message, Profile } from "@/lib/data";
import { runTasks } from "@/lib/runner";
import { category, factors, totalScore } from "@/lib/scoring";
import { createClient } from "@/lib/supabase/server";
import { callScript, emailSequence, suggestReply, whatsappDraft } from "@/lib/templates";
import { classify, type Intent } from "../../supabase/functions/_shared/intent";

// Access is enforced by row level security: only the owner can read or write.
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const num = (form: FormData, key: string, fallback = 0) => {
  const value = Number(text(form, key) || fallback);
  return Number.isFinite(value) ? value : fallback;
};

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function signIn(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: text(form, "email"), password: text(form, "password") });
  redirect(error ? "/login?error=1" : "/");
}

export async function signOut() {
  await (await createClient()).auth.signOut();
  redirect("/login");
}

export async function saveProfile(form: FormData) {
  const fields = ["business_name", "website", "services", "target_customers", "tone", "cta", "sender_name", "postal_address"];
  const supabase = await createClient();
  check((await supabase.from("business_profile").update(Object.fromEntries(fields.map((f) => [f, text(form, f)]))).eq("id", 1)).error);
}

export async function addKnowledge(form: FormData) {
  const supabase = await createClient();
  check((await supabase.from("knowledge_items").insert({ kind: text(form, "kind"), title: text(form, "title"), content: text(form, "content") })).error);
}

export async function deleteKnowledge(id: string) {
  const supabase = await createClient();
  check((await supabase.from("knowledge_items").delete().eq("id", id)).error);
}

export async function createCampaign(form: FormData) {
  const supabase = await createClient();
  check((await supabase.from("campaigns").insert({
    name: text(form, "name"), industry: text(form, "industry"), location: text(form, "location"),
    lead_target: num(form, "lead_target", 15), min_rating: num(form, "min_rating", 3.5),
    budget_usd: num(form, "budget_usd", 5), exclusions: text(form, "exclusions"),
  })).error);
}

export async function setCampaignStatus(id: string, status: "active" | "paused") {
  const supabase = await createClient();
  check((await supabase.from("campaigns").update({ status }).eq("id", id)).error);
}

export async function addLead(form: FormData) {
  const supabase = await createClient();
  const optional = (key: string) => text(form, key) || null;
  check((await supabase.from("leads").insert({
    campaign_id: text(form, "campaign_id"), business_name: text(form, "business_name"), city: optional("city"),
    website: optional("website"), contact_name: optional("contact_name"), email: optional("email"),
    phone: optional("phone"), whatsapp: optional("whatsapp"),
  })).error);
}

export async function scoreLead(id: string, form: FormData) {
  const breakdown = Object.fromEntries(factors.map((f) => [f.key, num(form, f.key)]));
  const score = totalScore(breakdown);
  const supabase = await createClient();
  const { error } = await supabase.from("leads").update({
    score, score_breakdown: breakdown, recommended_service: text(form, "recommended_service") || null,
  }).eq("id", id);
  check(error);
  // Scoring only moves leads that have not been contacted yet.
  check((await supabase.from("leads").update({ status: category(score).status }).eq("id", id).in("status", ["new", "qualified", "rejected"])).error);
}

export async function setLeadStatus(id: string, form: FormData) {
  const supabase = await createClient();
  check((await supabase.from("leads").update({ status: text(form, "status"), deal_value: num(form, "deal_value") }).eq("id", id)).error);
}

export async function markDoNotContact(id: string) {
  const supabase = await createClient();
  check((await supabase.from("leads").update({ status: "do_not_contact" }).eq("id", id)).error);
}

async function leadAndProfile(leadId: string) {
  const supabase = await createClient();
  const [lead, profile] = await Promise.all([
    supabase.from("leads").select("*").eq("id", leadId).single(),
    supabase.from("business_profile").select("*").single(),
  ]);
  if (lead.error || profile.error) throw new Error((lead.error ?? profile.error)!.message);
  return { supabase, lead: lead.data as Lead, profile: profile.data as Profile };
}

/** Creates template drafts, replacing unapproved ones. Approved and sent steps are kept. */
export async function generateDrafts(leadId: string) {
  const { supabase, lead, profile } = await leadAndProfile(leadId);
  if (lead.status === "do_not_contact") throw new Error("This lead is on the do-not-contact list.");
  check((await supabase.from("messages").delete().eq("lead_id", leadId).eq("kind", "sequence")
    .eq("direction", "outbound").in("status", ["draft", "cancelled"])).error);
  const existing = await supabase.from("messages").select("channel, step").eq("lead_id", leadId).eq("kind", "sequence").eq("direction", "outbound");
  check(existing.error);
  const taken = new Set((existing.data ?? []).map((m) => `${m.channel}:${m.step}`));
  const drafts = [
    ...(lead.email ? emailSequence(lead, profile).map((e) => ({ ...e, channel: "email" })) : []),
    ...(lead.whatsapp ? [{ channel: "whatsapp", step: 1, subject: "", body: whatsappDraft(lead, profile) }] : []),
    ...(lead.phone ? [{ channel: "call_script", step: 1, subject: "", body: callScript(lead, profile) }] : []),
  ].filter((d) => !taken.has(`${d.channel}:${d.step}`));
  if (drafts.length) check((await supabase.from("messages").insert(drafts.map((d) => ({ ...d, lead_id: leadId })))).error);
}

export async function saveMessage(id: string, form: FormData) {
  const supabase = await createClient();
  const changes: { body: string; subject?: string } = { body: text(form, "body").replace(/\r\n/g, "\n") };
  if (form.has("subject")) changes.subject = text(form, "subject");
  check((await supabase.from("messages").update(changes).eq("id", id).in("status", ["draft", "approved"])).error);
}

// Follow-ups go out two days apart: days 1, 3, 5 and 7. Replies go at once.
const schedule = (m: Pick<Message, "kind" | "step">) =>
  new Date(Date.now() + (m.kind === "reply" ? 0 : (m.step - 1) * 2 * 24 * 60 * 60 * 1000)).toISOString();

async function approve(ids: { id: string; kind: string; step: number }[]) {
  const supabase = await createClient();
  for (const m of ids) {
    check((await supabase.from("messages").update({ status: "approved", scheduled_at: schedule(m) }).eq("id", m.id).eq("status", "draft")).error);
  }
}

export async function approveMessage(id: string, kind: string, step: number) {
  await approve([{ id, kind, step }]);
}

export async function approveSequence(leadId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("messages").select("id, kind, step").eq("lead_id", leadId)
    .eq("channel", "email").eq("kind", "sequence").eq("direction", "outbound").eq("status", "draft");
  check(error);
  await approve(data ?? []);
}

export async function discardMessage(id: string) {
  const supabase = await createClient();
  check((await supabase.from("messages").update({ status: "cancelled" }).eq("id", id).in("status", ["draft", "approved"])).error);
}

export async function draftReply(leadId: string, intent: string) {
  const { supabase, lead, profile } = await leadAndProfile(leadId);
  const body = suggestReply(intent as Intent, lead, profile);
  if (!body) throw new Error("No reply is suggested for this kind of message.");
  check((await supabase.from("messages").delete().eq("lead_id", leadId).eq("kind", "reply").eq("direction", "outbound").eq("status", "draft")).error);
  check((await supabase.from("messages").insert({
    lead_id: leadId, channel: "email", kind: "reply", body, subject: `Re: A quick question about ${lead.business_name}`,
  })).error);
}

export async function logReply(leadId: string, form: FormData) {
  const body = text(form, "body");
  if (!body) return;
  const intent = classify(body);
  const supabase = await createClient();
  check((await supabase.from("messages").insert({
    lead_id: leadId, channel: "email", direction: "inbound", status: "received", subject: "Reply", body, intent,
  })).error);
  if (!["unsubscribe", "out_of_office"].includes(intent)) await draftReply(leadId, intent);
}

export async function addActivity(leadId: string, kind: "call" | "whatsapp" | "note", form: FormData) {
  const supabase = await createClient();
  const outcome = text(form, "outcome");
  const callback = text(form, "callback_at");
  check((await supabase.from("activities").insert({
    lead_id: leadId, kind, outcome, notes: text(form, "notes"), callback_at: callback ? new Date(callback).toISOString() : null,
  })).error);
  if (outcome === "do_not_contact") await markDoNotContact(leadId);
  else if (outcome === "not_interested") check((await supabase.from("leads").update({ status: "lost" }).eq("id", leadId)).error);
  else if (outcome === "interested") check((await supabase.from("leads").update({ status: "opportunity" }).eq("id", leadId)).error);
  else if (kind !== "note") check((await supabase.from("leads").update({ status: "contacted" }).eq("id", leadId).in("status", ["new", "qualified"])).error);
}

export async function createMeeting(leadId: string, form: FormData) {
  const supabase = await createClient();
  // The browser sends local time without a zone; the offset field makes it exact.
  const startsAt = new Date(`${text(form, "starts_at")}:00${text(form, "offset") || "+05:30"}`);
  check((await supabase.from("meetings").insert({ lead_id: leadId, starts_at: startsAt.toISOString(), notes: text(form, "notes") })).error);
  check((await supabase.from("leads").update({ status: "meeting" }).eq("id", leadId).neq("status", "do_not_contact")).error);
}

export async function setMeetingStatus(id: string, status: "done" | "cancelled") {
  const supabase = await createClient();
  check((await supabase.from("meetings").update({ status }).eq("id", id)).error);
}

export async function queueTask(form: FormData) {
  const instruction = text(form, "instruction");
  if (!instruction) return;
  const supabase = await createClient();
  check((await supabase.from("agent_tasks").insert({ instruction: instruction.slice(0, 2000) })).error);
  runTasks();
}

export async function cancelTask(id: string) {
  const supabase = await createClient();
  check((await supabase.from("agent_tasks").update({ status: "cancelled" }).eq("id", id).eq("status", "queued")).error);
}
