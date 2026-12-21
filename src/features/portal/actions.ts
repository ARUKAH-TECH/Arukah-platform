"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  db,
  endSession,
  isLocked,
  nameKey,
  normalisePhone,
  recordAttempt,
  startSession,
  verifySecret,
  viewableStudent,
} from "@/server/portal/core";
import { looseAnswer, type Question } from "@/server/portal/data";
import { startBillPayment } from "@/server/portal/payments";

export type SignInResult = { ok: true } | { ok: false; reason: "wrong" | "locked" | "missing" | "error" };

/** Student: name + 4 digits. Parent: phone + 4 digits. Same answer for "no such person" and "wrong code". */
export async function signIn(kind: "student" | "parent", who: string, pin: string): Promise<SignInResult> {
  const code = String(pin ?? "").trim();
  if (!/^\d{4}$/.test(code) || !String(who ?? "").trim()) return { ok: false, reason: "missing" };
  try {
    if (kind === "student") {
      const key = nameKey(who);
      if (key.length < 2) return { ok: false, reason: "missing" };
      const lockKey = `student:${key}`;
      if (await isLocked(lockKey)) return { ok: false, reason: "locked" };
      const { data } = await db().from("sp_students").select("id, code_hash").eq("name_key", key).eq("status", "active").limit(20);
      let found: string | null = null;
      for (const s of data ?? []) {
        if (await verifySecret(code, s.code_hash)) {
          found = s.id;
          break;
        }
      }
      if (!data?.length) await verifySecret(code, null); // same time either way
      await recordAttempt(lockKey, Boolean(found));
      if (!found) return { ok: false, reason: "wrong" };
      await startSession("student", found);
      return { ok: true };
    }
    const phone = normalisePhone(who);
    if (!phone) return { ok: false, reason: "missing" };
    const lockKey = `parent:${phone}`;
    if (await isLocked(lockKey)) return { ok: false, reason: "locked" };
    const { data } = await db().from("sp_parents").select("id, code_hash, status").eq("phone", phone).maybeSingle();
    const ok = Boolean(data && data.status === "active" && (await verifySecret(code, data.code_hash)));
    if (!data) await verifySecret(code, null);
    await recordAttempt(lockKey, ok);
    if (!ok || !data) return { ok: false, reason: "wrong" };
    await startSession("parent", data.id);
    return { ok: true };
  } catch (error) {
    console.error("[portal] sign-in failed", error instanceof Error ? error.message : error);
    return { ok: false, reason: "error" };
  }
}

export async function signOut() {
  await endSession();
  redirect("/students");
}

export type TaskSubmitResult = { ok: true; score: number; outOf: number; waiting: boolean } | { ok: false; message: string };

/** A student hands in an online task once. Choice and short answers are marked here; written ones wait for the teacher. */
export async function submitTask(taskId: string, given: string[]): Promise<TaskSubmitResult> {
  const view = await viewableStudent();
  if (!view || view.person.kind !== "student") return { ok: false, message: "Please sign in as the student to answer." };
  const student = view.student;
  if (!/^[0-9a-f-]{36}$/.test(taskId)) return { ok: false, message: "Task not found." };
  const { data: task } = await db().from("sp_tasks").select("id, questions, target, class_level, student_id, published").eq("id", taskId).maybeSingle();
  const forMe =
    task &&
    task.published &&
    (task.target === "all" || (task.target === "class" && task.class_level === student.class_level) || (task.target === "student" && task.student_id === student.id));
  if (!task || !forMe) return { ok: false, message: "Task not found." };
  const { data: already } = await db().from("sp_task_answers").select("id").eq("task_id", taskId).eq("student_id", student.id).maybeSingle();
  if (already) return { ok: false, message: "You have already handed in this task." };

  const questions = (task.questions ?? []) as Question[];
  let score = 0;
  let outOf = 0;
  let waiting = false;
  const answers = questions.map((q, i) => {
    const marks = q.marks > 0 ? q.marks : 1;
    outOf += marks;
    const g = String(given?.[i] ?? "").slice(0, 2000);
    if (q.kind === "written") {
      waiting = true;
      return { given: g, correct: null, awarded: 0 };
    }
    const accepted = q.kind === "choice" ? [q.answer] : q.answer.split("|");
    const correct = g.trim() !== "" && accepted.some((a) => looseAnswer(a) === looseAnswer(g));
    if (correct) score += marks;
    return { given: g, correct, awarded: correct ? marks : 0 };
  });
  const { error } = await db()
    .from("sp_task_answers")
    .insert({ task_id: taskId, student_id: student.id, answers, score, out_of: outOf, status: waiting ? "submitted" : "marked", marked_at: waiting ? null : new Date().toISOString() });
  if (error) {
    console.error("[portal] task submit failed", error.message);
    return { ok: false, message: "Your answers couldn't be saved. Please try again." };
  }
  revalidatePath("/students/home");
  revalidatePath("/admin/students/tasks");
  return { ok: true, score, outOf, waiting };
}

/** Starts a Mobile Money / card payment for the balance of one bill. */
export async function payBill(billId: string, studentId?: string): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const view = await viewableStudent(studentId);
  if (!view) return { ok: false, message: "Please sign in again." };
  return startBillPayment(billId, view.student.id);
}
