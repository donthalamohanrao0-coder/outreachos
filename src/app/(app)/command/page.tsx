import { cancelTask, queueTask } from "@/app/actions";
import { AutoRefresh, Submit } from "@/components/client";
import { Badge, Empty, PageHeader } from "@/components/ui-kit";
import { db, rows } from "@/lib/data";
import { autoRun } from "@/lib/runner";

const examples = [
  "Find 10 independent dental clinics in Texas and add them to a new campaign.",
  "Research every unresearched lead and score it.",
  "Write personalised email sequences for leads scoring above 85.",
  "Draft replies for everyone who answered this week.",
];

type Task = { id: string; instruction: string; status: string; result: string; created_at: string };

export default async function CommandPage() {
  const tasks = await rows<Task>((await db()).from("agent_tasks").select("*").order("created_at", { ascending: false }).limit(30));

  return (
    <>
      <AutoRefresh />
      <PageHeader title="Command Center" subtitle="Tell your AI team what to do. Claude Code does the work." />
      <form action={queueTask} className="card space-y-3 shadow-[0_0_60px_-25px_#7c5cff]">
        <textarea className="input" name="instruction" rows={3} maxLength={2000} required placeholder="What should the agents do?" aria-label="Instruction" />
        <Submit className="btn btn-primary">Queue task</Submit>
        <p className="text-xs text-muted-foreground">
          {autoRun() ? "Claude Code starts by itself when you queue a task." : "In Claude Code, type “run my OutreachOS tasks” to process the queue."} Nothing is sent without your approval.
        </p>
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        {examples.map((example) => (
          <form key={example} action={queueTask}>
            <input type="hidden" name="instruction" value={example} />
            <Submit className="card glow w-full cursor-pointer text-left text-sm text-muted-foreground">{example}</Submit>
          </form>
        ))}
      </div>

      <h2 className="font-semibold">Task history</h2>
      {tasks.length === 0 && <Empty>No tasks yet.</Empty>}
      {tasks.map((t) => (
        <div key={t.id} className="card glow flex items-start justify-between gap-3 text-sm">
          <div>
            <p>{t.instruction}</p>
            {t.result && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{t.result}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Badge>{t.status}</Badge>
            {t.status === "queued" && <form action={cancelTask.bind(null, t.id)}><Submit className="btn btn-danger">Cancel</Submit></form>}
          </div>
        </div>
      ))}
    </>
  );
}
