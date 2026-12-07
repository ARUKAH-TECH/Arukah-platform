import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { requireTeacher } from "@/server/zec/teacher";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Learners' results" };
export const dynamic = "force-dynamic";

/** Released results of the examinations this teacher submitted. */
export default async function TeacherResultsList() {
  const me = await requireTeacher();
  const { data } = await db()
    .from("zec_submissions")
    .select("id, title, exam_id, zec_classes(name), zec_subjects(name), zec_exams!zec_submissions_exam_id_fkey(status, results_status, released_at)")
    .eq("teacher_id", me.id)
    .not("exam_id", "is", null)
    .order("updated_at", { ascending: false });
  const rows = ((data ?? []) as unknown as { id: string; title: string; exam_id: string; zec_classes: { name: string }; zec_subjects: { name: string }; zec_exams: { status: string; results_status: string } | null }[]).filter(
    (r) => r.zec_exams?.results_status === "released" || r.zec_exams?.status === "closed",
  );
  return (
    <div className="flex flex-col gap-5">
      <Link href="/zec/teacher/home" className="text-sm underline">
        ← Back
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">Learners&apos; results</h1>
      <Card>
        {rows.length ? (
          <ul className="flex flex-col gap-3">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/zec/teacher/results/${r.exam_id}`} className="font-semibold underline">
                  {r.title}
                </Link>
                <span className="block text-sm text-foreground/70">
                  {r.zec_subjects.name} · {r.zec_classes.name}
                  {r.zec_exams?.results_status !== "released" && " · provisional, for review"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">Results of your examinations appear here when each exam closes (provisional), and after release.</p>
        )}
      </Card>
    </div>
  );
}
