export const factors = [
  { key: "industry", label: "Target industry match", max: 20 },
  { key: "geography", label: "Geographic match", max: 10 },
  { key: "size", label: "Business size match", max: 10 },
  { key: "opportunity", label: "Automation opportunity", max: 25 },
  { key: "relevance", label: "Service relevance", max: 15 },
  { key: "contact", label: "Contact availability", max: 10 },
  { key: "decision_maker", label: "Decision-maker known", max: 10 },
] as const;

export type Breakdown = Partial<Record<(typeof factors)[number]["key"], number>>;

export function totalScore(breakdown: Breakdown) {
  return factors.reduce((sum, f) => {
    const value = Number(breakdown[f.key] ?? 0);
    return sum + (Number.isFinite(value) ? Math.min(f.max, Math.max(0, Math.round(value))) : 0);
  }, 0);
}

export function category(score: number | null) {
  if (score === null) return { label: "Not scored", tone: "muted", status: "new" } as const;
  if (score >= 85) return { label: "High fit", tone: "pink", status: "qualified" } as const;
  if (score >= 70) return { label: "Good fit", tone: "green", status: "qualified" } as const;
  if (score >= 50) return { label: "Manual review", tone: "amber", status: "new" } as const;
  return { label: "Low fit", tone: "red", status: "rejected" } as const;
}
