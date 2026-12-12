// Catch-up days (owner, 12 Dec 2026): after the start window, learners who missed an examination
// may still start it for up to 7 days. The real end is closes_at + catchup_days.
export const lastStart = (e: { closes_at: string; catchup_days?: number | null }) => Date.parse(e.closes_at) + Math.min(7, Math.max(0, Number(e.catchup_days ?? 0))) * 86_400_000;
export const inCatchup = (e: { closes_at: string; catchup_days?: number | null }, now = Date.now()) => now >= Date.parse(e.closes_at) && now < lastStart(e);
