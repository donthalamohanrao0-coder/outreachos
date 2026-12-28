import Link from "next/link";
import { Bars } from "@/components/charts";
import { Counter } from "@/components/client";
import { Badge, Empty, PageHeader, Score } from "@/components/ui-kit";
import { db, rows, type Lead, type Message } from "@/lib/data";

export default async function OverviewPage() {
  const supabase = await db();
  const [leads, messages] = await Promise.all([
    rows<Lead>(supabase.from("leads").select("*").order("score", { ascending: false, nullsFirst: false })),
    rows<Message>(supabase.from("messages").select("*")),
  ]);
  const count = (test: (l: Lead) => boolean) => leads.filter(test).length;
  const sent = messages.filter((m) => m.status === "sent").length;
  const replied = new Set(messages.filter((m) => m.direction === "inbound").map((m) => m.lead_id)).size;
  const drafts = messages.filter((m) => m.status === "draft" && m.channel === "email").length;
  const contacted = count((l) => !["new", "qualified", "rejected"].includes(l.status));
  const meetings = count((l) => l.status === "meeting");

  const cards = [
    ["Total leads", leads.length, "/leads"], ["Qualified", count((l) => (l.score ?? 0) >= 70), "/leads?min=70"],
    ["Awaiting approval", drafts, "/outreach"], ["Emails sent", sent, "/outreach?tab=sent"],
    ["Replies", replied, "/inbox"], ["Meetings", meetings, "/meetings"],
  ] as const;

  return (
    <>
      <PageHeader title="Overview" subtitle="Your outreach at a glance" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map(([label, value, href]) => (
          <Link key={label} href={href} className="card glow">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="gradient-text text-4xl font-semibold"><Counter value={value} /></p>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card glow min-w-0">
          <h2 className="mb-3 font-semibold">Lead funnel</h2>
          <Bars data={[
            { name: "Found", value: leads.length },
            { name: "Researched", value: count((l) => l.findings.length > 0) },
            { name: "Qualified", value: count((l) => (l.score ?? 0) >= 70) },
            { name: "Contacted", value: contacted },
            { name: "Replied", value: replied },
            { name: "Meetings", value: meetings },
          ]} />
        </section>
        <section className="card glow min-w-0 space-y-3">
          <h2 className="font-semibold">Top prospects</h2>
          {leads.length === 0 && <Empty>No leads yet.</Empty>}
          {leads.slice(0, 5).map((l) => (
            <Link key={l.id} href={`/leads/${l.id}`} className="flex items-center justify-between gap-2 rounded-lg p-2 text-sm transition hover:bg-violet-500/10">
              <span className="min-w-0">
                {l.business_name}
                <span className="block truncate text-xs text-muted-foreground">{[l.email, l.phone ?? l.whatsapp].filter(Boolean).join(" · ") || "No contact details"}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:gap-2"><Score value={l.score} /><Badge>{l.status}</Badge></span>
            </Link>
          ))}
        </section>
      </div>
    </>
  );
}
