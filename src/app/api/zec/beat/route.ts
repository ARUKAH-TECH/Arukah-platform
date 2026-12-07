import { ownAttempt, roomState } from "@/server/zec/attempt";

// Learner's exam page signals every 15 seconds; the server keeps the clock and the current question.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { attemptId?: unknown };
  const a = await ownAttempt(body.attemptId);
  if (!a) return Response.json({ error: "not allowed" }, { status: 403 });
  return Response.json(await roomState(a), { headers: { "cache-control": "no-store" } });
}
