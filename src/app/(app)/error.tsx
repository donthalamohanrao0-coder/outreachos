"use client";

export default function ErrorPage({ error, unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <div className="card space-y-3 border-rose-500/40">
      <h2 className="text-lg font-semibold">That did not work</h2>
      <p className="text-sm text-muted-foreground">{error.message}</p>
      <button className="btn" onClick={() => unstable_retry()}>Try again</button>
    </div>
  );
}
