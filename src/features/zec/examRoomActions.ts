"use server";

import { feeState } from "@/server/zec/fees";
import { redirect } from "next/navigation";
import { db, logActivity, requireLearner } from "@/server/zec/core";
import { advance, autoMark, ownAttempt } from "@/server/zec/attempt";

const UUID = /^[0-9a-f-]{36}$/;

export async function startExam(f: FormData) {
  const me = await requireLearner();
  const examId = String(f.get("exam") ?? "");
  if (!UUID.test(examId)) redirect("/zec/home");
  if (f.get("read") !== "yes") redirect(`/zec/exam/${examId}?confirm=1`);
  const { data: ex } = await db().from("zec_exams").select("is_trial").eq("id", examId).maybeSingle();
  // The Try Test is always free.
  if (!ex?.is_trial && (await feeState(me.id)).due) redirect(`/zec/exam/${examId}?problem=${encodeURIComponent("Pay this month's ZEC fee first (on your dashboard), then start the examination.")}`);
  const { error } = await db().rpc("zec_start_attempt", { p_learner: me.id, p_exam: examId });
  if (error) redirect(`/zec/exam/${examId}?problem=${encodeURIComponent(error.message.slice(0, 120))}`);
  await logActivity(me.id, "learner", "examination started", { exam: examId });
  redirect(`/zec/exam/${examId}`);
}

/** Manual submission after the learner confirmed. */
export async function submitExam(attemptId: string): Promise<{ ok: boolean }> {
  const a = await ownAttempt(attemptId);
  if (!a) return { ok: false };
  const clock = await advance(a.id);
  if (clock.status === "in_progress") {
    const s = db();
    await s.from("zec_attempts").update({ status: "submitted", submitted_at: new Date().toISOString(), submit_kind: "manual" }).eq("id", a.id).eq("status", "in_progress");
    await s.from("zec_attempt_events").insert({ attempt_id: a.id, kind: "submit" });
  }
  await autoMark(a.id);
  return { ok: true };
}

/** Try Test only: clear this learner's attempt so the test can be taken again (many learners can try on one account). */
export async function retryTrial(f: FormData) {
  const me = await requireLearner();
  const examId = String(f.get("exam") ?? "");
  if (!UUID.test(examId)) redirect("/zec/home");
  const s = db();
  const { data: ex } = await s.from("zec_exams").select("is_trial").eq("id", examId).maybeSingle();
  if (!ex?.is_trial) redirect(`/zec/results/${examId}`);
  await s.from("zec_attempts").delete().eq("exam_id", examId).eq("learner_id", me.id).neq("status", "in_progress");
  await logActivity(me.id, "learner", "try test reset", { exam: examId });
  redirect(`/zec/exam/${examId}`);
}
