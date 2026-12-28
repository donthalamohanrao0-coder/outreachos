import Link from "next/link";
import { setLeadStatus } from "@/app/actions";
import { Submit } from "@/components/client";
import { PageHeader, Score } from "@/components/ui-kit";
import { db, rows, type Lead } from "@/lib/data";

const stages = ["qualified", "contacted", "replied", "meeting", "opportunity", "won", "lost"];

export default async function PipelinePage() {
  const leads = await rows<Lead>((await db()).from("leads").select("*").order("score", { ascending: false, nullsFirst: false }));
  const open = leads.filter((l) => ["meeting", "opportunity"].includes(l.status)).reduce((n, l) => n + Number(l.deal_value), 0);
  const won = leads.filter((l) => l.status === "won").reduce((n, l) => n + Number(l.deal_value), 0);

  return (
    <>
      <PageHeader title="Pipeline" subtitle={`Open value $${open.toLocaleString("en-US")} · Won $${won.toLocaleString("en-US")}`} />
      <div className="flex gap-3 overflow-x-auto pb-3">
        {stages.map((stage) => {
          const cards = leads.filter((l) => l.status === stage);
          return (
            <section key={stage} className="w-60 shrink-0 space-y-3" data-testid={`stage-${stage}`}>
              <h2 className="text-sm font-semibold capitalize">{stage} <span className="text-muted-foreground">{cards.length}</span></h2>
              {cards.map((l) => (
                <article key={l.id} className="card glow space-y-2 p-3 text-sm">
                  <Link className="font-medium hover:text-violet-700 dark:hover:text-violet-300" href={`/leads/${l.id}`}>{l.business_name}</Link>
                  <div><Score value={l.score} /></div>
                  <form action={setLeadStatus.bind(null, l.id)} className="flex gap-1">
                    <input type="hidden" name="deal_value" value={l.deal_value} />
                    <select className="input py-1" name="status" defaultValue={stage} aria-label={`Move ${l.business_name}`}>
                      {stages.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <Submit>Move</Submit>
                  </form>
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
