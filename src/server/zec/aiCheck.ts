import "server-only";
import { db } from "@/server/zec/core";

/** How many papers the owner can check in his free ChatGPT each day (default 1). */
export async function aiPerDay(): Promise<number> {
  const { data } = await db().from("zec_settings").select("value").eq("key", "ai_checks_per_day").maybeSingle();
  const v = Number(data?.value);
  return Number.isInteger(v) && v >= 1 && v <= 50 ? v : 1;
}

/**
 * First come, first served: papers waiting for review and not yet checked, oldest submission first.
 * Ghana time is UTC, so "today" starts at UTC midnight.
 */
export async function aiQueue(): Promise<{ perDay: number; usedToday: number; left: number; order: string[] }> {
  const s = db();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const [perDay, { count }, { data }] = await Promise.all([
    aiPerDay(),
    s.from("zec_submissions").select("id", { count: "exact", head: true }).gte("ai_checked_at", today.toISOString()),
    s
      .from("zec_submissions")
      .select("id")
      .in("status", ["pending_review", "resubmitted"])
      .is("ai_checked_at", null)
      .order("submitted_at", { ascending: true, nullsFirst: false })
      .order("updated_at", { ascending: true }),
  ]);
  const usedToday = count ?? 0;
  return { perDay, usedToday, left: Math.max(0, perDay - usedToday), order: (data ?? []).map((x) => x.id) };
}

/** Where a paper stands in the ChatGPT queue. */
export function aiTurn(q: { left: number; order: string[] }, id: string): { place: number; now: boolean } {
  const place = q.order.indexOf(id) + 1;
  return { place, now: place > 0 && place <= q.left };
}
