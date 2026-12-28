import Link from "next/link";
import { MessageCard } from "@/components/message-card";
import { Empty, PageHeader } from "@/components/ui-kit";
import { db, rows, type Message } from "@/lib/data";

type Row = Message & { leads: { business_name: string; whatsapp: string | null } };

const tabs = {
  approvals: { label: "Pending approval", test: (m: Row) => m.channel === "email" && m.status === "draft" },
  scheduled: { label: "Scheduled", test: (m: Row) => m.status === "approved" || m.status === "sending" },
  sent: { label: "Sent", test: (m: Row) => m.status === "sent" || m.status === "failed" },
  whatsapp: { label: "WhatsApp", test: (m: Row) => m.channel === "whatsapp" && m.status !== "cancelled" },
  calls: { label: "Cold calls", test: (m: Row) => m.channel === "call_script" && m.status !== "cancelled" },
};

export default async function OutreachPage({ searchParams }: PageProps<"/outreach">) {
  const { tab } = await searchParams;
  const current = (typeof tab === "string" && tab in tabs ? tab : "approvals") as keyof typeof tabs;
  const all = await rows<Row>((await db()).from("messages").select("*, leads(business_name, whatsapp)").eq("direction", "outbound").order("created_at").order("step"));
  const shown = all.filter(tabs[current].test);

  return (
    <>
      <PageHeader title="Outreach" subtitle="Review drafts before anything is sent" />
      <div className="flex flex-wrap gap-2">
        {Object.entries(tabs).map(([key, t]) => (
          <Link key={key} href={`/outreach?tab=${key}`} className={`btn ${key === current ? "btn-primary" : ""}`}>
            {t.label} ({all.filter(t.test).length})
          </Link>
        ))}
      </div>
      {shown.length === 0 && <Empty>Nothing here.</Empty>}
      <div className="grid gap-4 xl:grid-cols-2">
        {shown.map((m) => (
          <MessageCard key={m.id} m={m} whatsapp={m.leads.whatsapp}
            title={<Link className="font-semibold text-violet-700 dark:text-violet-300 hover:underline" href={`/leads/${m.lead_id}`}>{m.leads.business_name}</Link>} />
        ))}
      </div>
    </>
  );
}
