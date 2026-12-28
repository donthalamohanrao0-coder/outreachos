import Link from "next/link";
import { setMeetingStatus } from "@/app/actions";
import { Submit } from "@/components/client";
import { Badge, Empty, PageHeader } from "@/components/ui-kit";
import { db, rows } from "@/lib/data";

type Meeting = { id: string; lead_id: string; starts_at: string; notes: string; status: string; leads: { business_name: string } };
type Callback = { id: string; lead_id: string; callback_at: string; notes: string; leads: { business_name: string } };

const when = (date: string) => new Date(date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function MeetingsPage() {
  const supabase = await db();
  const [meetings, callbacks] = await Promise.all([
    rows<Meeting>(supabase.from("meetings").select("*, leads(business_name)").order("starts_at")),
    rows<Callback>(supabase.from("activities").select("*, leads(business_name)").not("callback_at", "is", null).order("callback_at")),
  ]);

  return (
    <>
      <PageHeader title="Meetings" subtitle="Booked meetings and promised callbacks (IST)" />
      {meetings.length === 0 && <Empty>No meetings booked. Book one from a lead page.</Empty>}
      {meetings.map((m) => (
        <article key={m.id} className="card glow flex flex-wrap items-center gap-3 text-sm">
          <div className="mr-auto">
            <Link className="font-semibold hover:text-violet-700 dark:hover:text-violet-300" href={`/leads/${m.lead_id}`}>{m.leads.business_name}</Link>
            <p className="text-muted-foreground">{when(m.starts_at)} {m.notes && `· ${m.notes}`}</p>
          </div>
          <Badge>{m.status}</Badge>
          {m.status === "scheduled" && (
            <>
              <form action={setMeetingStatus.bind(null, m.id, "done")}><Submit>Done</Submit></form>
              <form action={setMeetingStatus.bind(null, m.id, "cancelled")}><Submit className="btn btn-danger">Cancel</Submit></form>
            </>
          )}
        </article>
      ))}
      <h2 className="font-semibold">Callbacks</h2>
      {callbacks.length === 0 && <Empty>No callbacks scheduled.</Empty>}
      {callbacks.map((c) => (
        <Link key={c.id} href={`/leads/${c.lead_id}`} className="card glow block text-sm">
          <b>{c.leads.business_name}</b> · {when(c.callback_at)} {c.notes}
        </Link>
      ))}
    </>
  );
}
