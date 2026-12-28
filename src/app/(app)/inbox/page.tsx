import Link from "next/link";
import { draftReply } from "@/app/actions";
import { Submit } from "@/components/client";
import { MessageCard } from "@/components/message-card";
import { Badge, Empty, PageHeader } from "@/components/ui-kit";
import { db, rows, type Message } from "@/lib/data";

type Row = Message & { leads: { business_name: string; status: string } };

export default async function InboxPage() {
  const all = await rows<Row>((await db()).from("messages").select("*, leads(business_name, status)")
    .or("direction.eq.inbound,kind.eq.reply").neq("status", "cancelled").order("created_at"));
  const threads = Object.values(Object.groupBy(all, (m) => m.lead_id)).map((t) => t!).reverse();

  return (
    <>
      <PageHeader title="Inbox" subtitle="Replies, what they mean, and suggested answers" />
      {threads.length === 0 && <Empty>No replies yet. You can log one on any lead page.</Empty>}
      {threads.map((thread) => {
        const lead = thread[0].leads;
        const last = thread.filter((m) => m.direction === "inbound").at(-1);
        return (
          <section key={thread[0].lead_id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Link className="mr-auto text-lg font-semibold hover:text-violet-700 dark:hover:text-violet-300" href={`/leads/${thread[0].lead_id}`}>{lead.business_name}</Link>
              <Badge>{lead.status}</Badge>
              {last?.intent && !["unsubscribe", "out_of_office"].includes(last.intent) && (
                <form action={draftReply.bind(null, thread[0].lead_id, last.intent)}><Submit>Regenerate suggestion</Submit></form>
              )}
            </div>
            {thread.map((m) => <MessageCard key={m.id} m={m} />)}
          </section>
        );
      })}
    </>
  );
}
