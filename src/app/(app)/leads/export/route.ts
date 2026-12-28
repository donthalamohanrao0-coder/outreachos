import { toCsv } from "@/lib/csv";
import { db, rows, type Lead } from "@/lib/data";

export async function GET() {
  const leads = await rows<Lead>((await db()).from("leads").select("*").order("score", { ascending: false, nullsFirst: false }));
  const columns = ["business_name", "city", "contact_name", "email", "phone", "website", "score", "recommended_service", "status"] as const;
  return new Response(toCsv([[...columns], ...leads.map((l) => columns.map((c) => l[c]))]), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="leads.csv"' },
  });
}
