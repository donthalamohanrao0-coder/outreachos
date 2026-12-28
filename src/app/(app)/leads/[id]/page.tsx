import { notFound } from "next/navigation";
import { addActivity, approveSequence, createMeeting, generateDrafts, logReply, markDoNotContact, scoreLead, setLeadStatus } from "@/app/actions";
import { Submit } from "@/components/client";
import { MessageCard } from "@/components/message-card";
import { Badge, Empty, PageHeader, Score } from "@/components/ui-kit";
import { db, rows, type Lead, type Message } from "@/lib/data";
import { factors } from "@/lib/scoring";

type Activity = { id: string; kind: string; outcome: string; notes: string; callback_at: string | null; created_at: string };

export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  const { id } = await params;
  const supabase = await db();
  const { data } = await supabase.from("leads").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const lead = data as Lead;
  const [messages, activities] = await Promise.all([
    rows<Message>(supabase.from("messages").select("*").eq("lead_id", id).order("created_at").order("step")),
    rows<Activity>(supabase.from("activities").select("*").eq("lead_id", id).order("created_at", { ascending: false })),
  ]);
  const blocked = lead.status === "do_not_contact";
  const sequence = messages.filter((m) => m.kind === "sequence" && m.direction === "outbound");
  const conversation = messages.filter((m) => m.kind === "reply" || m.direction === "inbound");

  return (
    <>
      <PageHeader title={lead.business_name} subtitle={[lead.city, lead.contact_name, lead.email, lead.phone].filter(Boolean).join(" · ")}>
        <div className="flex items-center gap-2">
          <Score value={lead.score} /><Badge>{lead.status}</Badge>
          {lead.phone && <a className="btn" href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}>Call</a>}
          {!blocked && <form action={markDoNotContact.bind(null, id)}><Submit className="btn btn-danger" confirm="Stop all outreach to this lead for good?">Do not contact</Submit></form>}
        </div>
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="card glow space-y-3 text-sm">
          <h2 className="text-base font-semibold">Research</h2>
          {lead.website && /^https?:\/\//.test(lead.website) && <a className="text-violet-700 dark:text-violet-300 underline" href={lead.website} target="_blank" rel="noreferrer">{lead.website}</a>}
          {lead.rating && <p>Rating {lead.rating} from {lead.review_count ?? "?"} reviews</p>}
          {lead.description && <p>{lead.description}</p>}
          {lead.pain_points && <p><b>Potential pain points:</b> {lead.pain_points}</p>}
          {lead.findings.length === 0 && <p className="text-muted-foreground">Not researched yet.</p>}
          {lead.findings.map((f, i) => (
            <p key={i} className="flex gap-2">
              <Badge tone={f.kind === "observed" ? "green" : "amber"}>{f.kind}</Badge>
              <span>{f.statement}{" "}{/^https?:\/\//.test(f.source_url) && <a className="underline" href={f.source_url} target="_blank" rel="noreferrer">source</a>}</span>
            </p>
          ))}
        </section>

        <form action={scoreLead.bind(null, id)} className="card glow space-y-2 text-sm">
          <h2 className="text-base font-semibold">Qualification</h2>
          {factors.map((f) => (
            <label key={f.key} className="flex items-center justify-between gap-3">
              <span>{f.label} <span className="text-muted-foreground">/ {f.max}</span></span>
              <input className="input max-w-24" type="number" name={f.key} min={0} max={f.max} defaultValue={lead.score_breakdown[f.key] ?? 0} />
            </label>
          ))}
          <input className="input" name="recommended_service" placeholder="Recommended service" defaultValue={lead.recommended_service ?? ""} />
          <Submit>Save score</Submit>
        </form>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Outreach</h2>
        {!blocked && <form action={generateDrafts.bind(null, id)}><Submit>Generate drafts</Submit></form>}
        {sequence.some((m) => m.channel === "email" && m.status === "draft") && (
          <form action={approveSequence.bind(null, id)}><Submit className="btn btn-primary">Approve whole sequence</Submit></form>
        )}
      </div>
      {sequence.length === 0 && <Empty>No drafts yet. Generate template drafts, or ask Claude Code for researched ones.</Empty>}
      <div className="grid gap-4 xl:grid-cols-2">
        {sequence.map((m) => <MessageCard key={m.id} m={m} whatsapp={lead.whatsapp} />)}
      </div>
      <p className="text-xs text-muted-foreground">Save edits before approving. Your postal address and an opt-out line are added when an email is sent.</p>

      <h2 className="text-lg font-semibold">Conversation</h2>
      {conversation.map((m) => <MessageCard key={m.id} m={m} />)}
      <form action={logReply.bind(null, id)} className="card space-y-2">
        <textarea className="input" name="body" rows={3} required placeholder="Paste a reply you received. It is classified and a response is suggested." aria-label="Reply received" />
        <Submit>Log reply</Submit>
      </form>

      <div className="grid gap-4 xl:grid-cols-3">
        <form action={addActivity.bind(null, id, "call")} className="card glow space-y-2 text-sm">
          <h2 className="text-base font-semibold">Log a call</h2>
          <select className="input" name="outcome" aria-label="Call outcome">
            {["no_answer", "callback", "interested", "not_interested", "do_not_contact"].map((o) => <option key={o} value={o}>{o.replaceAll("_", " ")}</option>)}
          </select>
          <label className="block">Call back at<input className="input" type="datetime-local" name="callback_at" /></label>
          <textarea className="input" name="notes" rows={2} placeholder="Notes" />
          <Submit>Save call</Submit>
        </form>
        <form action={createMeeting.bind(null, id)} className="card glow space-y-2 text-sm">
          <h2 className="text-base font-semibold">Book a meeting</h2>
          <label className="block">When (IST)<input className="input" type="datetime-local" name="starts_at" required /></label>
          <textarea className="input" name="notes" rows={2} placeholder="Agenda" />
          <Submit>Book meeting</Submit>
        </form>
        <form action={setLeadStatus.bind(null, id)} className="card glow space-y-2 text-sm">
          <h2 className="text-base font-semibold">Pipeline</h2>
          <select className="input" name="status" defaultValue={lead.status} key={lead.status} aria-label="Stage">
            {["new", "qualified", "rejected", "contacted", "replied", "meeting", "opportunity", "won", "lost", "do_not_contact"].map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
          </select>
          <label className="block">Deal value (USD)<input className="input" type="number" min={0} name="deal_value" defaultValue={lead.deal_value} /></label>
          <Submit>Update</Submit>
        </form>
      </div>

      <section className="card space-y-2 text-sm">
        <h2 className="text-base font-semibold">History</h2>
        {activities.length === 0 && <p className="text-muted-foreground">No calls or notes yet.</p>}
        {activities.map((a) => <p key={a.id}><Badge tone="cyan">{a.kind}</Badge> {a.outcome.replaceAll("_", " ")} {a.notes}</p>)}
        {lead.whatsapp && (
          <form action={addActivity.bind(null, id, "whatsapp")}>
            <input type="hidden" name="outcome" value="messaged" /><Submit>Mark WhatsApp as contacted</Submit>
          </form>
        )}
      </section>
    </>
  );
}
