import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { requireTeacher } from "@/server/zec/teacher";
import { AutoRefresh } from "@/features/zec/AutoRefresh";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Live monitor" };
export const dynamic = "force-dynamic";

const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" }) : "—");
const day = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" });
const mins = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

type Attempt = {
  id: string;
  status: string;
  started_at: string | null;
  last_beat_at: string | null;
  used_ms: number;
  offline: boolean;
  submitted_at: string | null;
  submit_kind: string | null;
  exits: number;
  screenshots: number;
  disconnects: number;
  q_index: number | null;
  zec_learners: { ziva_id: string; zec_classes: { name: string } | null } | null;
};

/** Read-only view of learners writing the teacher's own examinations: during the paper and after. ZEC IDs only. */
export default async function TeacherMonitor({ searchParams }: PageProps<"/zec/teacher/monitor">) {
  const me = await requireTeacher();
  const sp = await searchParams;
  const s = db();
  const [{ data: subs }, { data: mine }] = await Promise.all([
    s
      .from("zec_submissions")
      .select("exam_id, zec_exams!zec_submissions_exam_id_fkey(id, title, duration_min, opens_at, closes_at, status, subject_id, zec_subjects(name))")
      .eq("teacher_id", me.id)
      .not("exam_id", "is", null),
    s.from("zec_teacher_subjects").select("subject_id").eq("teacher_id", me.id),
  ]);
  // Only the teacher's own papers, in the subject(s) they are registered for.
  const subjects = new Set((mine ?? []).map((x) => x.subject_id));
  type Exam = { id: string; title: string; duration_min: number; opens_at: string; closes_at: string; status: string; subject_id: string; zec_subjects: { name: string } };
  const exams = ((subs ?? []) as unknown as { zec_exams: Exam | null }[])
    .map((x) => x.zec_exams)
    .filter((e): e is Exam => Boolean(e) && ["published", "closed"].includes(e!.status) && subjects.has(e!.subject_id))
    .sort((a, b) => Date.parse(b.opens_at) - Date.parse(a.opens_at));
  const now = Date.now();
  const wanted = String(sp.exam ?? "");
  const exam =
    exams.find((e) => e.id === wanted) ?? exams.find((e) => e.status === "published" && Date.parse(e.opens_at) <= now) ?? exams[0];

  const { data } = exam
    ? await s
        .from("zec_attempts")
        .select("id, status, started_at, last_beat_at, used_ms, offline, submitted_at, submit_kind, exits, screenshots, disconnects, q_index, zec_learners(ziva_id, zec_classes(name))")
        .eq("exam_id", exam.id)
        .order("started_at", { ascending: true })
    : { data: [] };
  const rows = (data ?? []) as unknown as Attempt[];
  const dur = (exam?.duration_min ?? 0) * 60000;
  const writing = rows.filter((r) => r.status === "in_progress").length;
  const done = rows.filter((r) => r.status === "submitted").length;
  const flagged = rows.filter((r) => r.screenshots > 0 || r.exits > 0);

  return (
    <div className="flex flex-col gap-5">
      <AutoRefresh seconds={20} />
      <Link href="/zec/teacher/home" className="text-sm underline">
        ← Back
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">📡 Live monitor</h1>
      {!exam ? (
        <Card>
          <p className="text-sm">When one of your papers is published, you can watch learners writing it here.</p>
        </Card>
      ) : (
        <>
          {exams.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {exams.map((e) => (
                <Link
                  key={e.id}
                  href={`/zec/teacher/monitor?exam=${e.id}`}
                  className={`rounded-full border px-3 py-1.5 text-sm ${e.id === exam.id ? "border-[#0b3d91] bg-[#0b3d91] text-white" : "border-black/15 bg-white dark:border-white/15 dark:bg-zinc-900"}`}
                >
                  {e.title}
                </Link>
              ))}
            </div>
          )}
          <Card>
            <p className="font-semibold">{exam.title}</p>
            <p className="text-sm text-foreground/70">
              {exam.zec_subjects.name} · {day(exam.opens_at)} to {day(exam.closes_at)} · {exam.duration_min} min
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <p className="rounded-xl bg-blue-50 p-2 text-blue-950">
                <span className="block text-2xl font-bold">{writing}</span>
                <span className="text-xs">writing now</span>
              </p>
              <p className="rounded-xl bg-green-50 p-2 text-green-950">
                <span className="block text-2xl font-bold">{done}</span>
                <span className="text-xs">submitted</span>
              </p>
              <p className="rounded-xl bg-red-50 p-2 text-red-950">
                <span className="block text-2xl font-bold">{flagged.length}</span>
                <span className="text-xs">warning signs</span>
              </p>
            </div>
            <p className="mt-2 text-xs text-foreground/60">Updates every 20 seconds.</p>
          </Card>

          {flagged.length > 0 && (
            <Card>
              <p className="font-semibold text-red-800">⚠️ Possible cheating signs</p>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {flagged.map((r) => (
                  <li key={r.id}>
                    <span className="font-mono font-bold">{r.zec_learners?.ziva_id}</span>:{" "}
                    {[r.screenshots > 0 && `tried a screenshot ${r.screenshots}×`, r.exits > 0 && `left the exam page ${r.exits}×`].filter(Boolean).join(" · ")}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-foreground/60">These are signs, not proof: a phone call or a weak network can also make a learner leave the page.</p>
            </Card>
          )}

          <Card>
            <p className="font-semibold">All learners ({rows.length})</p>
            {rows.length === 0 ? (
              <p className="mt-2 text-sm text-foreground/60">No learner has started this paper yet.</p>
            ) : (
              <ul className="mt-2 flex flex-col divide-y divide-black/10 dark:divide-white/10">
                {rows.map((r) => {
                  const live = r.status === "in_progress";
                  const gap = r.last_beat_at ? now - Date.parse(r.last_beat_at) : 0;
                  const online = live && !r.offline && gap < 35000;
                  const left = Math.max(0, dur - r.used_ms - (online ? gap : 0));
                  return (
                    <li key={r.id} className="py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold">{r.zec_learners?.ziva_id}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            r.status === "absent" ? "bg-red-100 text-red-800" : !live ? "bg-green-100 text-green-900" : online ? "bg-blue-100 text-blue-900" : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {r.status === "absent" ? "Absent" : !live ? `Submitted${r.submit_kind === "auto" ? " (time up)" : ""}` : online ? "Writing · online" : "Writing · offline"}
                        </span>
                      </div>
                      {r.status !== "absent" && (
                        <p className="text-xs text-foreground/70">
                          {r.zec_learners?.zec_classes?.name ?? ""} · started {time(r.started_at)} ·{" "}
                          {live ? `question ${(r.q_index ?? 0) + 1} · ${mins(left)} left` : `submitted ${time(r.submitted_at)}`}
                          {r.screenshots > 0 && <strong className="text-red-700"> · screenshot {r.screenshots}×</strong>}
                          {r.exits > 0 && <strong className="text-amber-800"> · left page {r.exits}×</strong>}
                          {r.disconnects > 0 && ` · network cut ${r.disconnects}×`}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
