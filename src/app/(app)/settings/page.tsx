import { Badge, PageHeader } from "@/components/ui-kit";
import { db, rows } from "@/lib/data";

const integrations = [
  ["Supabase", "Database, sign-in and scheduled sending.", "Connected"],
  ["Apify", "Lead discovery and website research. Connect it in Claude Code.", "Used by Claude Code"],
  ["Gmail", "Sending and reply detection. Set the Google secrets on the Edge Function.", "Set in Supabase"],
  ["OutreachOS MCP", "Lets Claude Code work with this app. See mcp-server/.", "Used by Claude Code"],
];

export default async function SettingsPage() {
  const blocked = await rows<{ email: string; created_at: string }>((await db()).from("suppressions").select("*").order("created_at"));

  return (
    <>
      <PageHeader title="Settings" subtitle="Integrations and the do-not-contact list" />
      <div className="grid gap-3 md:grid-cols-2">
        {integrations.map(([name, detail, status]) => (
          <article key={name} className="card glow space-y-2 text-sm">
            <div className="flex justify-between"><h2 className="font-semibold">{name}</h2><Badge tone={status === "Connected" ? "green" : "muted"}>{status}</Badge></div>
            <p className="text-muted-foreground">{detail}</p>
          </article>
        ))}
      </div>
      <section className="card space-y-2 text-sm">
        <h2 className="text-base font-semibold">Do not contact ({blocked.length})</h2>
        {blocked.map((s) => <p key={s.email}>{s.email}</p>)}
      </section>
    </>
  );
}
