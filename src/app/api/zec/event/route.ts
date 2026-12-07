import { db } from "@/server/zec/core";
import { ownAttempt } from "@/server/zec/attempt";

// Records when the learner leaves and comes back to the exam page, and computer
// screenshot-key presses (evidence for review only, never proof on its own).
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { attemptId?: unknown; kind?: unknown };
  const a = await ownAttempt(body.attemptId);
  if (!a || a.status !== "in_progress" || (body.kind !== "exit" && body.kind !== "return" && body.kind !== "screenshot")) return new Response(null, { status: 204 });
  const s = db();
  await s.from("zec_attempt_events").insert({ attempt_id: a.id, kind: body.kind });
  const { data } = await s.from("zec_attempts").select("exits, returns, screenshots").eq("id", a.id).single();
  if (data)
    await s
      .from("zec_attempts")
      .update(body.kind === "exit" ? { exits: data.exits + 1 } : body.kind === "return" ? { returns: data.returns + 1 } : { screenshots: data.screenshots + 1 })
      .eq("id", a.id);
  return new Response(null, { status: 204 });
}
