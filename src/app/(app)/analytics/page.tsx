import { Bars, Trend } from "@/components/charts";
import { PageHeader } from "@/components/ui-kit";
import { db, rows, type Lead, type Message } from "@/lib/data";
import { lastDays } from "@/lib/dates";
import { category } from "@/lib/scoring";

export default async function AnalyticsPage() {
  const supabase = await db();
  const [leads, messages, runs] = await Promise.all([
    rows<Lead>(supabase.from("leads").select("score, status")),
    rows<Message>(supabase.from("messages").select("lead_id, direction, status, sent_at, intent, channel")),
    rows<{ cost_usd: number }>(supabase.from("agent_runs").select("cost_usd")),
  ]);
  const sent = messages.filter((m) => m.status === "sent");
  const contacted = new Set(sent.map((m) => m.lead_id));
  const replied = new Set(messages.filter((m) => m.direction === "inbound" && contacted.has(m.lead_id)).map((m) => m.lead_id));
  const days = lastDays(14);
  const group = (values: string[]) => Object.entries(Object.groupBy(values, (v) => v)).map(([name, list]) => ({ name: name.replaceAll("_", " "), value: list!.length }));

  const stats = [
    ["Reply rate", contacted.size ? `${Math.round((replied.size / contacted.size) * 100)}%` : "–"],
    ["Emails sent", sent.length],
    ["Failed sends", messages.filter((m) => m.status === "failed").length],
    ["Agent cost", `$${runs.reduce((n, r) => n + Number(r.cost_usd), 0).toFixed(2)}`],
  ];

  return (
    <>
      <PageHeader title="Analytics" subtitle="How the campaigns are performing" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="card glow"><p className="text-sm text-muted-foreground">{label}</p><p className="gradient-text text-3xl font-semibold">{value}</p></div>
        ))}
      </div>
      <section className="card glow">
        <h2 className="mb-3 font-semibold">Emails sent, last 14 days</h2>
        <Trend data={days.map((d) => ({ name: d.slice(5), value: sent.filter((m) => m.sent_at?.startsWith(d)).length }))} />
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card glow"><h2 className="mb-3 font-semibold">Lead quality</h2><Bars data={group(leads.map((l) => category(l.score).label))} /></section>
        <section className="card glow"><h2 className="mb-3 font-semibold">Reply intent</h2><Bars data={group(messages.filter((m) => m.intent).map((m) => m.intent!))} /></section>
      </div>
    </>
  );
}
