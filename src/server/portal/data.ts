import "server-only";
import { db, type PortalStudent } from "@/server/portal/core";

export type Score = { id: string; subject: string; title: string; score: number; out_of: number; taken_on: string; comment: string };
export type ReportSubject = { subject: string; class_score: number | null; test_score: number | null; remark: string };
export type Report = {
  id: string;
  student_id: string;
  term: string;
  academic_year: string;
  subjects: ReportSubject[];
  lessons_attended: number | null;
  lessons_total: number | null;
  conduct: string;
  attitude: string;
  interest: string;
  teacher_remark: string;
  next_term_begins: string | null;
  released: boolean;
  issued_on: string;
};
export type Bill = { id: string; title: string; amount_ghs: number; due_on: string | null; status: string; created_at: string; paid: number; balance: number };
export type Payment = { id: string; bill_id: string; amount_ghs: number; method: string; reference: string | null; status: string; paid_at: string | null; note: string; created_at: string };
export type Notice = { id: string; title: string; body: string; created_at: string };
export type Question = { q: string; kind: "choice" | "short" | "written"; options: string[]; answer: string; marks: number };
export type Task = { id: string; title: string; subject: string; instructions: string; questions: Question[]; due_on: string | null; created_at: string };
export type TaskAnswer = { task_id: string; answers: { given: string; correct: boolean | null; awarded: number }[]; score: number; out_of: number; status: string; teacher_comment: string; submitted_at: string };

const num = (v: unknown) => (v == null ? 0 : Number(v));

export const REPORT_COLUMNS =
  "id, student_id, term, academic_year, subjects, lessons_attended, lessons_total, conduct, attitude, interest, teacher_remark, next_term_begins, released, issued_on";

function audienceFilter(student: PortalStudent) {
  // target all, or this student's class, or this student.
  const cls = student.class_level.replace(/[,()"]/g, "");
  return `target.eq.all,and(target.eq.class,class_level.eq."${cls}"),and(target.eq.student,student_id.eq.${student.id})`;
}

export async function billsFor(studentId: string): Promise<{ bills: Bill[]; payments: Payment[]; balance: number }> {
  const [{ data: billRows }, { data: payRows }] = await Promise.all([
    db().from("sp_bills").select("id, title, amount_ghs, due_on, status, created_at").eq("student_id", studentId).order("created_at", { ascending: false }),
    db().from("sp_payments").select("id, bill_id, amount_ghs, method, reference, status, paid_at, note, created_at").eq("student_id", studentId).order("created_at", { ascending: false }),
  ]);
  const payments = ((payRows ?? []) as Payment[]).map((p) => ({ ...p, amount_ghs: num(p.amount_ghs) }));
  const paidBy = new Map<string, number>();
  for (const p of payments) if (p.status === "paid") paidBy.set(p.bill_id, (paidBy.get(p.bill_id) ?? 0) + p.amount_ghs);
  const bills = ((billRows ?? []) as Omit<Bill, "paid" | "balance">[]).map((b) => {
    const amount = num(b.amount_ghs);
    const paid = paidBy.get(b.id) ?? 0;
    return { ...b, amount_ghs: amount, paid, balance: b.status === "cancelled" ? 0 : Math.max(0, Math.round((amount - paid) * 100) / 100) };
  });
  return { bills, payments, balance: bills.reduce((s, b) => s + b.balance, 0) };
}

export async function overview(student: PortalStudent) {
  const [{ data: scoreRows }, { data: reportRows }, { data: noticeRows }, { data: taskRows }, { data: answerRows }, money] = await Promise.all([
    db().from("sp_scores").select("id, subject, title, score, out_of, taken_on, comment").eq("student_id", student.id).order("taken_on", { ascending: false }).limit(200),
    db().from("sp_reports").select(REPORT_COLUMNS).eq("student_id", student.id).eq("released", true).order("created_at", { ascending: false }),
    db().from("sp_notices").select("id, title, body, created_at").or(audienceFilter(student)).order("created_at", { ascending: false }).limit(30),
    db().from("sp_tasks").select("id, title, subject, instructions, questions, due_on, created_at").eq("published", true).or(audienceFilter(student)).order("created_at", { ascending: false }).limit(50),
    db().from("sp_task_answers").select("task_id, answers, score, out_of, status, teacher_comment, submitted_at").eq("student_id", student.id),
    billsFor(student.id),
  ]);
  const scores = ((scoreRows ?? []) as Score[]).map((s) => ({ ...s, score: num(s.score), out_of: num(s.out_of) }));
  const average = scores.length ? Math.round((scores.reduce((t, s) => t + (s.score / s.out_of) * 100, 0) / scores.length) * 10) / 10 : null;
  const answers = new Map(((answerRows ?? []) as TaskAnswer[]).map((a) => [a.task_id, { ...a, score: num(a.score), out_of: num(a.out_of) }]));
  return {
    scores,
    average,
    reports: (reportRows ?? []) as Report[],
    notices: (noticeRows ?? []) as Notice[],
    tasks: ((taskRows ?? []) as Task[]).map((t) => ({ ...t, answer: answers.get(t.id) ?? null })),
    ...money,
  };
}

export function taskOutOf(questions: Question[]) {
  return questions.reduce((s, q) => s + (q.marks > 0 ? q.marks : 1), 0);
}

/** "B. 7/8" / " 7/8 " → "7/8": loose matching for short answers. */
export function looseAnswer(s: string) {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").replace(/[.]+$/, "").trim();
}

export type Course = { id: string; category: string; code: string; title: string; active: boolean; sort: number };

/** The subjects/courses a learner is registered for: the newest academic year that has any. */
export async function registrationsFor(studentId: string): Promise<{ year: string | null; courses: Course[]; years: string[] }> {
  const { data } = await db().from("sp_registrations").select("academic_year, sp_courses(id, category, code, title, active, sort)").eq("student_id", studentId);
  const rows = ((data ?? []) as unknown as { academic_year: string; sp_courses: Course | null }[]).filter((r) => r.sp_courses);
  const years = [...new Set(rows.map((r) => r.academic_year))].sort().reverse();
  const year = years[0] ?? null;
  const courses = rows
    .filter((r) => r.academic_year === year)
    .map((r) => r.sp_courses as Course)
    .sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code) || a.title.localeCompare(b.title));
  return { year, courses, years };
}

/** Names to suggest for scores and reports: registered titles, else the old free-text list. */
export async function subjectNamesFor(student: PortalStudent) {
  const { courses } = await registrationsFor(student.id);
  return courses.length ? courses.map((c) => c.title) : student.subjects;
}

export const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export type Meeting = { id: string; day: number; starts: string; ends: string | null; subject: string; note: string };

/** "16:00:00" → "4:00 pm" */
export function clock(t: string | null) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export async function meetingsFor(studentId: string): Promise<Meeting[]> {
  const { data } = await db().from("sp_meetings").select("id, day, starts, ends, subject, note").eq("student_id", studentId).order("day").order("starts");
  return (data ?? []) as Meeting[];
}

/** "Mon, Wed, Sat" */
export function meetingDays(m: Meeting[]) {
  return [...new Set(m.map((x) => x.day))].map((d) => DAYS[d].slice(0, 3)).join(", ");
}

export type Material = { id: string; item: string; quantity: string; note: string; status: "needed" | "provided" };

export async function materialsFor(studentId: string): Promise<Material[]> {
  const { data } = await db().from("sp_materials").select("id, item, quantity, note, status").eq("student_id", studentId).order("status").order("created_at");
  return (data ?? []) as Material[];
}
