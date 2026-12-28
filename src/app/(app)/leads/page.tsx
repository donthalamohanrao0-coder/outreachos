import Link from "next/link";
import { addLead } from "@/app/actions";
import { Submit } from "@/components/client";
import { Badge, Empty, PageHeader, Score } from "@/components/ui-kit";
import { db, rows, type Campaign, type Lead } from "@/lib/data";

const statuses = ["new", "qualified", "rejected", "contacted", "replied", "meeting", "opportunity", "won", "lost", "do_not_contact"];

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const query = await searchParams;
  const q = String(query.q ?? "").toLowerCase();
  const status = String(query.status ?? "");
  const min = Number(query.min ?? 0) || 0;

  const supabase = await db();
  const [all, campaigns] = await Promise.all([
    rows<Lead>(supabase.from("leads").select("*").order("score", { ascending: false, nullsFirst: false })),
    rows<Campaign>(supabase.from("campaigns").select("*").order("created_at", { ascending: false })),
  ]);
  const leads = all.filter((l) =>
    (!q || `${l.business_name} ${l.city} ${l.contact_name} ${l.email}`.toLowerCase().includes(q)) &&
    (!status || l.status === status) && (!min || (l.score ?? 0) >= min));

  return (
    <>
      <PageHeader title="Leads" subtitle={`${leads.length} of ${all.length} shown`}>
        <a className="btn" href="/leads/export" download>Export CSV</a>
      </PageHeader>

      <form className="card flex flex-wrap gap-3">
        <input className="input max-w-xs" name="q" placeholder="Search business, city, email" defaultValue={q} aria-label="Search" />
        <select className="input max-w-44" name="status" defaultValue={status} aria-label="Status">
          <option value="">All statuses</option>
          {statuses.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
        </select>
        <input className="input max-w-32" name="min" type="number" min={0} max={100} placeholder="Min score" defaultValue={min || ""} aria-label="Minimum score" />
        <button className="btn">Filter</button>
        <Link className="btn" href="/leads">Clear</Link>
      </form>

      {leads.length === 0 ? <Empty>No leads match.</Empty> : (
        <div className="card overflow-x-auto p-2">
          <table className="table">
            <thead><tr>{["Business", "City", "Score", "Contact", "Email", "Phone / WhatsApp", "Source", "Status"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id}>
                  <td><Link className="font-medium hover:text-violet-700 dark:hover:text-violet-300" href={`/leads/${l.id}`}>{l.business_name}</Link></td>
                  <td>{l.city}</td>
                  <td><Score value={l.score} /></td>
                  <td className="text-muted-foreground">{l.contact_name ?? "Not found"}</td>
                  <td>{l.email ? <a className="hover:underline" href={`mailto:${l.email}`}>{l.email}</a> : <span className="text-muted-foreground">Not found</span>}</td>
                  <td className="whitespace-nowrap">{l.phone ?? l.whatsapp ?? <span className="text-muted-foreground">Not found</span>}</td>
                  <td>{l.website && /^https?:\/\//.test(l.website) ? <a className="text-violet-700 hover:underline dark:text-violet-300" href={l.website} target="_blank" rel="noreferrer">{new URL(l.website).hostname.replace("www.", "")}</a> : <span className="text-muted-foreground">Added by hand</span>}</td>
                  <td><Badge>{l.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="card">
        <summary className="cursor-pointer font-medium">Add a lead by hand</summary>
        {campaigns.length === 0 ? <p className="mt-3 text-sm">Create a campaign first.</p> : (
          <form action={addLead} className="mt-4 grid gap-3 md:grid-cols-3">
            <select className="input" name="campaign_id" aria-label="Campaign">{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <input className="input" name="business_name" placeholder="Business name" required />
            <input className="input" name="city" placeholder="City" />
            <input className="input" name="website" type="url" placeholder="Website (https://…)" />
            <input className="input" name="contact_name" placeholder="Contact name" />
            <input className="input" name="email" type="email" placeholder="Email" />
            <input className="input" name="phone" placeholder="Phone" />
            <input className="input" name="whatsapp" placeholder="Published WhatsApp number" />
            <Submit className="btn btn-primary">Add lead</Submit>
          </form>
        )}
      </details>
    </>
  );
}
