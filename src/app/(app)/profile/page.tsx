import { addKnowledge, deleteKnowledge, saveProfile } from "@/app/actions";
import { Submit } from "@/components/client";
import { Badge, PageHeader } from "@/components/ui-kit";
import { db, rows, type Profile } from "@/lib/data";

const fields = [
  ["business_name", "Business name"], ["website", "Website"], ["services", "Services"], ["target_customers", "Target customers"],
  ["tone", "Communication tone"], ["cta", "Preferred call to action"], ["sender_name", "Sender name"],
  ["postal_address", "Postal address (required to send email)"],
] as const;
const kinds = ["case_study", "testimonial", "pricing", "faq", "competitor", "exclusion", "note"];

export default async function ProfilePage() {
  const supabase = await db();
  const { data, error } = await supabase.from("business_profile").select("*").single();
  if (error) throw new Error("Profile not found. Is your user listed as the app owner? See the README.");
  const profile = data as Profile;
  const items = await rows<{ id: string; kind: string; title: string; content: string }>(supabase.from("knowledge_items").select("*").order("created_at"));

  return (
    <>
      <PageHeader title="Business Profile" subtitle="What the agents know about you" />
      <form action={saveProfile} className="card grid gap-3 md:grid-cols-2">
        {fields.map(([name, label]) => (
          <label key={name} className="space-y-1 text-sm">{label}<input className="input" name={name} defaultValue={profile[name]} key={profile[name]} /></label>
        ))}
        <div className="md:col-span-2"><Submit className="btn btn-primary">Save profile</Submit></div>
      </form>

      <h2 className="font-semibold">Knowledge base</h2>
      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((k) => (
          <article key={k.id} className="card glow space-y-2 text-sm">
            <div className="flex items-center gap-2"><Badge tone="violet">{k.kind}</Badge><b className="mr-auto">{k.title}</b>
              <form action={deleteKnowledge.bind(null, k.id)}><Submit className="btn btn-danger">Delete</Submit></form></div>
            <p className="whitespace-pre-wrap text-muted-foreground">{k.content}</p>
          </article>
        ))}
      </div>
      <form action={addKnowledge} className="card space-y-3">
        <div className="flex gap-3">
          <select className="input max-w-44" name="kind" aria-label="Kind">{kinds.map((k) => <option key={k} value={k}>{k.replaceAll("_", " ")}</option>)}</select>
          <input className="input" name="title" placeholder="Title" required />
        </div>
        <textarea className="input" name="content" rows={3} placeholder="Case study, price list, FAQ…" />
        <Submit>Add knowledge</Submit>
      </form>
    </>
  );
}
