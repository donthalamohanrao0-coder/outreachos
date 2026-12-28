import { category } from "@/lib/scoring";

const tones: Record<string, string> = {
  violet: "border-violet-400/40 bg-violet-500/15 text-violet-800 dark:text-violet-200",
  green: "border-emerald-400/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  amber: "border-amber-400/40 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  red: "border-rose-400/40 bg-rose-500/15 text-rose-800 dark:text-rose-200",
  cyan: "border-cyan-400/40 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200",
  pink: "border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-800 dark:text-fuchsia-200 shadow-[0_0_14px_-3px] shadow-fuchsia-500/60",
  muted: "border-border bg-muted text-muted-foreground",
};

const statusTones: Record<string, string> = {
  new: "muted", qualified: "violet", contacted: "cyan", replied: "amber", meeting: "pink", opportunity: "green",
  won: "green", lost: "red", rejected: "red", do_not_contact: "red", active: "green", paused: "amber",
  draft: "muted", approved: "violet", scheduled: "violet", sending: "cyan", sent: "green", failed: "red",
  cancelled: "muted", received: "cyan", queued: "amber", running: "cyan", done: "green",
};

export function Badge({ children, tone }: { children: string; tone?: string }) {
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${tones[tone ?? statusTones[children] ?? "muted"]}`}>
      {children.replaceAll("_", " ")}
    </span>
  );
}

export function Score({ value }: { value: number | null }) {
  const c = category(value);
  return <Badge tone={c.tone}>{value === null ? c.label : `${value} · ${c.label}`}</Badge>;
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="gradient-text text-3xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="card border-dashed text-center text-sm text-muted-foreground">{children}</p>
);
