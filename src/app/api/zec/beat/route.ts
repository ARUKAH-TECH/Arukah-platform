import { advance, ownAttempt } from "@/server/zec/attempt";

// Learner's exam page signals every 15 seconds; the server keeps the clock.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { attemptId?: unknown };
  const a = await ownAttempt(body.attemptId);
  if (!a) return Response.json({ error: "not allowed" }, { status: 403 });
  return Response.json(await advance(a.id), { headers: { "cache-control": "no-store" } });
}
