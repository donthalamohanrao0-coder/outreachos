import { createCampaign, setCampaignStatus } from "@/app/actions";
import { Submit } from "@/components/client";
import { Badge, Empty, PageHeader } from "@/components/ui-kit";
import { db, rows, type Campaign, type Lead } from "@/lib/data";

export default async function CampaignsPage() {
  const supabase = await db();
  const [campaigns, leads] = await Promise.all([
    rows<Campaign>(supabase.from("campaigns").select("*").order("created_at", { ascending: false })),
    rows<Lead>(supabase.from("leads").select("campaign_id, score, status")),
  ]);

  return (
    <>
      <PageHeader title="Campaigns" subtitle="Who you are targeting, and whether follow-ups are running" />
      {campaigns.length === 0 && <Empty>No campaigns yet. Create one below.</Empty>}
      <div className="grid gap-4 lg:grid-cols-2">
        {campaigns.map((c) => {
          const mine = leads.filter((l) => l.campaign_id === c.id);
          const progress = Math.min(100, Math.round((mine.length / c.lead_target) * 100));
          return (
            <article key={c.id} className="card glow space-y-3">
              <div className="flex justify-between gap-2"><h2 className="font-semibold">{c.name}</h2><Badge>{c.status}</Badge></div>
              <p className="text-sm text-muted-foreground">{[c.industry, c.location].filter(Boolean).join(" · ")} · rating ≥ {c.min_rating} · budget ${c.budget_usd}</p>
              <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 shadow-[0_0_14px_#7c5cff]" style={{ width: `${progress}%` }} /></div>
              <p className="text-sm">{mine.length} of {c.lead_target} leads · {mine.filter((l) => (l.score ?? 0) >= 70).length} qualified</p>
              <form action={setCampaignStatus.bind(null, c.id, c.status === "active" ? "paused" : "active")}>
                <Submit>{c.status === "active" ? "Pause" : "Resume"}</Submit>
              </form>
            </article>
          );
        })}
      </div>
      <form action={createCampaign} className="card grid gap-3 md:grid-cols-3">
        <h2 className="font-semibold md:col-span-3">New campaign</h2>
        <input className="input" name="name" placeholder="Campaign name" required />
        <input className="input" name="industry" placeholder="Industry" required />
        <input className="input" name="location" placeholder="Location" required />
        <label className="text-sm">Lead target<input className="input" name="lead_target" type="number" min={1} defaultValue={15} /></label>
        <label className="text-sm">Minimum rating<input className="input" name="min_rating" type="number" min={0} max={5} step={0.1} defaultValue={3.5} /></label>
        <label className="text-sm">Scraping budget (USD)<input className="input" name="budget_usd" type="number" min={0} step={0.5} defaultValue={5} /></label>
        <input className="input md:col-span-2" name="exclusions" placeholder="Exclude (e.g. large chains)" />
        <Submit className="btn btn-primary">Create campaign</Submit>
      </form>
    </>
  );
}
