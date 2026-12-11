import { db } from "@/server/zec/core";
import { ownAttempt, roomState } from "@/server/zec/attempt";

// The learner finished the current question early: move on. Never backwards.
// The next question starts now with its full share (spare seconds are not carried over).
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { attemptId?: unknown; index?: unknown };
  const a = await ownAttempt(body.attemptId);
  if (!a) return Response.json({ error: "not allowed" }, { status: 403 });
  const st = await roomState(a);
  if (st.status === "in_progress" && body.index === st.index && st.index < st.count) {
    await db().from("zec_attempts").update({ q_index: st.index + 1, q_started_ms: Math.round(st.elapsed) }).eq("id", a.id).lte("q_index", st.index);
    return Response.json(await roomState(a), { headers: { "cache-control": "no-store" } });
  }
  return Response.json(st, { headers: { "cache-control": "no-store" } });
}
