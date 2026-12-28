import { createClient } from "@/lib/supabase/server";

/** Unwraps a Supabase response so a failed query never looks like an empty list. */
export async function rows<T = Record<string, never>>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export type Lead = {
  id: string; campaign_id: string; business_name: string; website: string | null; city: string | null;
  contact_name: string | null; email: string | null; phone: string | null; whatsapp: string | null;
  rating: number | null; review_count: number | null; description: string; pain_points: string;
  score: number | null; score_breakdown: Record<string, number>; recommended_service: string | null;
  findings: { statement: string; kind: string; source_url: string }[]; status: string; deal_value: number; created_at: string;
};
export type Message = {
  id: string; lead_id: string; channel: string; step: number; kind: string; direction: string; subject: string; body: string;
  status: string; intent: string | null; error: string | null; scheduled_at: string | null; sent_at: string | null; created_at: string;
};
export type Campaign = {
  id: string; name: string; industry: string; location: string; status: string; lead_target: number;
  min_rating: number; exclusions: string; budget_usd: number; created_at: string;
};
export type Profile = {
  business_name: string; website: string; services: string; target_customers: string; tone: string;
  cta: string; sender_name: string; postal_address: string;
};

export const db = createClient;
