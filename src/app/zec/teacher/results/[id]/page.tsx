import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/server/zec/core";
import { requireTeacher } from "@/server/zec/teacher";
import { autoMark } from "@/server/zec/attempt";
import { computeResults } from "@/server/zec/results";
import { Card } from "../../../Card";

export const metadata: Metadata = { title: "Examination results" };
export const dynamic = "force-dynamic";

// A teacher sees results only for examinations they submitted, by ZEC ID only (no school names):
// provisional results (marked by the system) once the exam has closed, for review with the
// administrator; final results once released. Teachers cannot change marks.

export default async function TeacherResults({ params }: PageProps<"/zec/teacher/results/[id]">) {
  const me = await requireTeacher();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = db();
  const { data: exam } = await s
    .from("zec_exams")
    .select("id, title, status, results_status, submission_id, zec_subjects(name), zec_classes(name)")
    .eq("id", id)
    .maybeSingle();
  if (!exam?.submission_id) notFound();
  const { data: sub } = await s.from("zec_submissions").select("teacher_id").eq("id", exam.submission_id).maybeSingle();
  if (!sub || sub.teacher_id !== me.id) notFound();
  const provisional = exam.results_status !== "released";
  if (provisional && exam.status !== "closed") {
    return (
      <Card>
        <p>Results appear here when the examination has closed.</p>
        <Link href="/zec/teacher/home" className="mt-3 inline-block underline">
          Back to my dashboard
        </Link>
      </Card>
    );
  }

  if (provisional) {
    const { data: done } = await s.from("zec_attempts").select("id").eq("exam_id", id).eq("status", "submitted");
    await Promise.all((done ?? []).map((a) => autoMark(a.id)));
    if (done?.length) await computeResults(id);
  }
  const [{ data: attempts }, { data: results }, { data: qs }] = await Promise.all([
    s.from("zec_attempts").select("id, status").eq("exam_id", id),
    s.from("zec_results").select("total, max_total, pct, grade, position, zec_attempts(zec_learners(ziva_id))").eq("exam_id", id).eq("excluded", false).order("position"),
    s.from("zec_exam_questions").select("id, label, qtype, marks, is_drawing").eq("exam_id", id).order("sort"),
  ]);
  const wrote = (attempts ?? []).filter((a) => a.status === "submitted");
  const absent = (attempts ?? []).filter((a) => a.status === "absent").length;
  const rows = (results ?? []) as unknown as { total: number; max_total: number; pct: number; grade: string; position: number; zec_attempts: { zec_learners: { ziva_id: string } | null } }[];
  const pcts = rows.map((r) => Number(r.pct));
  const avg = pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : 0;
  const pass = pcts.filter((p) => p >= 50).length;
  const grades = new Map<string, number>();
  for (const r of rows) grades.set(r.grade || "-", (grades.get(r.grade || "-") ?? 0) + 1);

  const ids = wrote.map((a) => a.id);
  const { data: ans } = ids.length ? await s.from("zec_answers").select("question_id, auto_mark, admin_mark, answer_text, choice").in("attempt_id", ids) : { data: [] };
  const qrows = (qs ?? [])
    .filter((q) => q.qtype !== "heading" && !q.is_drawing)
    .map((q) => {
      const a = (ans ?? []).filter((x) => x.question_id === q.id);
      const marks = a.map((x) => Number(x.admin_mark ?? x.auto_mark ?? 0));
      const av = marks.length ? marks.reduce((p, c) => p + c, 0) / marks.length : 0;
      return {
        label: q.label || "-",
        marks: Number(q.marks),
        avg: Math.round(av * 10) / 10,
        pct: Number(q.marks) ? Math.round((av / Number(q.marks)) * 100) : 0,
        blank: ids.length - a.filter((x) => x.choice || (x.answer_text ?? "").trim()).length,
      };
    });

  const stat = (label: string, value: string | number) => (
    <div className="rounded-xl bg-black/5 p-3 dark:bg-white/5">
      <p className="text-xs text-foreground/70">{label}</p>
      <p className="text-lg font-bold">{value}</p>
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{exam.title}</h1>
        {provisional && (
          <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Provisional: marked by the system from your marking scheme. Check them and tell the administrator (Comments) if anything is wrong. Learners see results only after release.
          </p>
        )}
        <p className="text-sm text-foreground/70">
          {(exam.zec_subjects as unknown as { name: string }).name} · {(exam.zec_classes as unknown as { name: string }).name}
        </p>
      </div>
      <Card title="Summary">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stat("Wrote", wrote.length)}
          {stat("Absent", absent)}
          {stat("Highest", pcts.length ? `${Math.max(...pcts)}%` : "-")}
          {stat("Lowest", pcts.length ? `${Math.min(...pcts)}%` : "-")}
          {stat("Class average", `${avg}%`)}
          {stat("Pass rate (50%+)", pcts.length ? `${Math.round((pass / pcts.length) * 100)}%` : "-")}
        </div>
        <p className="mt-4 text-sm font-semibold">Grade distribution</p>
        <ul className="mt-1 flex flex-wrap gap-2 text-sm">
          {[...grades.entries()].map(([g, n]) => (
            <li key={g} className="rounded-full bg-blue-50 px-3 py-1 text-blue-950">
              Grade {g}: {n}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Question by question">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="py-1 pr-2">Question</th>
                <th className="pr-2">Marks</th>
                <th className="pr-2">Average</th>
                <th className="pr-2">Average %</th>
                <th>Not answered</th>
              </tr>
            </thead>
            <tbody>
              {qrows.map((q, i) => (
                <tr key={i} className="border-t border-black/10 dark:border-white/10">
                  <td className="py-1 pr-2">{q.label}</td>
                  <td className="pr-2">{q.marks}</td>
                  <td className="pr-2">{q.avg}</td>
                  <td className="pr-2">{q.pct}%</td>
                  <td>{q.blank}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Learners (by ZEC ID)">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="py-1 pr-2">Position</th>
                <th className="pr-2">ZEC ID</th>
                <th className="pr-2">Marks</th>
                <th className="pr-2">%</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-black/10 dark:border-white/10">
                  <td className="py-1 pr-2">{r.position}</td>
                  <td className="pr-2 font-mono">{r.zec_attempts.zec_learners?.ziva_id ?? "(removed)"}</td>
                  <td className="pr-2">
                    {Number(r.total)}/{Number(r.max_total)}
                  </td>
                  <td className="pr-2">{Number(r.pct)}</td>
                  <td>{r.grade || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-foreground/70">Marks, grades and positions are set by the administrator and cannot be changed here.</p>
      </Card>
      <Link href="/zec/teacher/home" className="text-center text-sm underline">
        Back to my dashboard
      </Link>
    </div>
  );
}
