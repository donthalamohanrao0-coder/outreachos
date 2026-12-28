import { approveMessage, discardMessage, saveMessage } from "@/app/actions";
import { CopyButton, Submit } from "@/components/client";
import { Badge } from "@/components/ui-kit";
import type { Message } from "@/lib/data";

const names: Record<string, string> = { email: "Email", whatsapp: "WhatsApp", call_script: "Call script" };

export function MessageCard({ m, whatsapp, title }: { m: Message; whatsapp?: string | null; title?: React.ReactNode }) {
  const inbound = m.direction === "inbound";
  const editable = !inbound && (m.status === "draft" || m.status === "approved");
  const number = whatsapp?.replace(/\D/g, "");

  return (
    <article className="card glow space-y-3" data-testid="message">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {title}
        <b>{inbound ? "Reply received" : m.kind === "reply" ? "Suggested reply" : `${names[m.channel]}${m.channel === "email" ? ` ${m.step}` : ""}`}</b>
        <Badge>{m.status}</Badge>
        {m.intent && <Badge tone="amber">{m.intent}</Badge>}
        {m.status === "approved" && m.scheduled_at && <span className="text-muted-foreground">sends {new Date(m.scheduled_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
        {m.error && <span className="text-rose-700 dark:text-rose-300">{m.error}</span>}
      </div>

      {editable ? (
        <form action={saveMessage.bind(null, m.id)} className="space-y-2">
          {m.channel === "email" && <input className="input" name="subject" aria-label="Subject" defaultValue={m.subject} key={m.subject} />}
          <textarea className="input" name="body" aria-label="Message" rows={6} defaultValue={m.body} key={m.body} />
          <Submit>Save</Submit>
        </form>
      ) : (
        <p className="whitespace-pre-wrap text-sm text-muted-foreground">{m.body}</p>
      )}

      {!inbound && (
        <div className="flex flex-wrap gap-2">
          {m.status === "draft" && m.channel === "email" && (
            <form action={approveMessage.bind(null, m.id, m.kind, m.step)}>
              <Submit className="btn btn-primary">{m.kind === "reply" ? "Approve & send" : "Approve and schedule"}</Submit>
            </form>
          )}
          {m.channel !== "email" && <CopyButton text={m.body} />}
          {m.channel === "whatsapp" && number && (
            <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/${number}?text=${encodeURIComponent(m.body)}`}>Open WhatsApp</a>
          )}
          {editable && <form action={discardMessage.bind(null, m.id)}><Submit className="btn btn-danger">Discard</Submit></form>}
        </div>
      )}
    </article>
  );
}
