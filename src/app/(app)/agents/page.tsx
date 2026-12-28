import { AutoRefresh } from "@/components/client";
import { Badge, Empty, PageHeader } from "@/components/ui-kit";
import { db, rows } from "@/lib/data";

const team = [
  ["business-analyst", "Understands your business"], ["lead-discovery", "Finds businesses"], ["data-manager", "Cleans lead data"],
  ["website-researcher", "Researches websites"], ["lead-qualifier", "Scores leads"], ["email-copywriter", "Writes emails"],
  ["whatsapp-writer", "Writes WhatsApp drafts"], ["cold-call-strategist", "Writes call scripts"], ["quality-checker", "Verifies claims"],
  ["reply-manager", "Reads replies"], ["response-writer", "Drafts answers"],
];

type Run = { id: string; agent: string; operation: string; status: string; records: number; cost_usd: number; error: string | null; created_at: string };

export default async function AgentsPage() {
  const runs = await rows<Run>((await db()).from("agent_runs").select("*").order("created_at", { ascending: false }).limit(50));

  return (
    <>
      <AutoRefresh />
      <PageHeader title="AI Agents" subtitle="Your Claude Code subagents and what they have done" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {team.map(([agent, job]) => {
          const running = runs.some((r) => r.agent === agent && r.status === "running");
          return (
            <div key={agent} className={`card glow ${running ? "border-cyan-400/60 shadow-[0_0_30px_-8px] shadow-cyan-400/60" : ""}`}>
              <p className="flex items-center gap-2 font-medium">
                <span className={`size-2 rounded-full ${running ? "animate-pulse bg-cyan-400" : "bg-foreground/20"}`} />{agent}
              </p>
              <p className="text-sm text-muted-foreground">{job}</p>
            </div>
          );
        })}
      </div>
      <h2 className="font-semibold">Activity log</h2>
      {runs.length === 0 ? <Empty>No agent activity yet.</Empty> : (
        <div className="card overflow-x-auto p-2">
          <table className="table">
            <thead><tr>{["Agent", "Operation", "Status", "Records", "Cost", "When"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td>{r.agent}</td><td>{r.operation} {r.error && <span className="text-rose-700 dark:text-rose-300">{r.error}</span>}</td>
                  <td><Badge>{r.status}</Badge></td><td>{r.records}</td><td>${Number(r.cost_usd).toFixed(2)}</td>
                  <td className="text-muted-foreground">{new Date(r.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
