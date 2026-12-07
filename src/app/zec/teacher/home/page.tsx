import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { allowedSubjects, requireTeacher } from "@/server/zec/teacher";
import { teacherMarkRead } from "@/features/zec/teacherActions";
import { ghanaShow, subStatus, type SubGroup } from "@/features/zec/submissionStatus";
import { Card } from "../../Card";
import { MyComments } from "@/features/zec/MyComments";

export const metadata: Metadata = { title: "Teacher dashboard" };
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  ref_no: string;
  title: string;
  status: string;
  updated_at: string;
  exam_id: string | null;
  zec_subjects: { name: string };
  zec_classes: { name: string };
  zec_exams: { status: string; opens_at: string; closes_at: string; duration_min: number; results_status: string } | null;
};

const GROUPS: { id: SubGroup; title: string }[] = [
  { id: "draft", title: "Drafts" },
  { id: "pending", title: "Pending approval" },
  { id: "returned", title: "Returned for correction" },
  { id: "approved", title: "Approved examinations" },
  { id: "rejected", title: "Rejected submissions" },
];

export default async function TeacherHome() {
  const me = await requireTeacher();
  const s = db();
  const [subjects, { data: subs }, { data: notes }, { data: myCode }] = await Promise.all([
    allowedSubjects(me.id),
    s
      .from("zec_submissions")
      .select("id, ref_no, title, status, updated_at, exam_id, zec_subjects(name), zec_classes(name), zec_exams!zec_submissions_exam_id_fkey(status, opens_at, closes_at, duration_min, results_status)")
      .eq("teacher_id", me.id)
      .order("updated_at", { ascending: false }),
    s.from("zec_teacher_notifications").select("id, title, body, link, created_at, read_at").eq("teacher_id", me.id).order("created_at", { ascending: false }).limit(20),
    s.from("zec_invite_codes").select("code").eq("owner_teacher_id", me.id).is("revoked_at", null).maybeSingle(),
  ]);
  const rows = (subs ?? []) as unknown as Row[];
  const unread = (notes ?? []).filter((n) => !n.read_at).length;
  const scheduled = rows.filter((r) => r.zec_exams && ["draft", "published"].includes(r.zec_exams.status));
  const released = rows.filter((r) => r.zec_exams?.results_status === "released");

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My dashboard</h1>
        <p className="text-sm text-foreground/70">
          {me.full_name} · Teacher contributor{me.teacher_no && <span className="font-mono"> · {me.teacher_no}</span>}
          {me.status !== "approved" && <strong className="text-red-700"> · Account deactivated: you cannot submit</strong>}
        </p>
      </div>
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Dashboard sections">
        {[
          ["#subjects", "My subjects"],
          ["/zec/teacher/submit", "Submit examination"],
          ["#submissions", "My submissions"],
          ["#schedules", "Schedules"],
          ["#results", "Results"],
          ["#notifications", `Notifications${unread ? ` (${unread})` : ""}`],
          ["#comments", "Comments"],
          ["/zec/teacher/account", "My account"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="rounded-full border border-black/15 bg-white px-3 py-1.5 dark:border-white/15 dark:bg-zinc-900">
            {label}
          </Link>
        ))}
      </nav>

      {me.status === "approved" && subjects.length > 0 && (
        <Link href="/zec/teacher/submit" className="inline-flex w-full items-center justify-center rounded-full bg-[#0b3d91] px-5 py-3 text-base font-semibold text-white">
          ➕ Submit a new examination
        </Link>
      )}

      {myCode && me.status === "approved" && (
        <Card title="Your invitation code for learners">
          <p className="rounded-xl bg-[#0b3d91]/10 px-4 py-3 text-center font-mono text-2xl font-bold tracking-wider">{myCode.code}</p>
          <p className="mt-2 text-sm">Give this code to JHS learners. They register at zivarukah.com/zec/register and get their ZEC ID at once.</p>
        </Card>
      )}

      <div id="subjects" className="scroll-mt-4">
        <Card title="My subjects">
          {subjects.length ? (
            <ul className="flex flex-wrap gap-2">
              {subjects.map((x) => (
                <li key={x.id} className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-950">
                  {x.name}
                  {!x.assigned && <span className="font-normal"> (Maths/Science)</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">No subjects yet. The administrator will assign your subjects.</p>
          )}
          <p className="mt-3 text-xs text-foreground/70">You can submit for B7, B8 and B9 in these subjects.</p>
        </Card>
      </div>

      <div id="submissions" className="flex scroll-mt-4 flex-col gap-4">
        <h2 className="text-lg font-bold tracking-tight">My submissions</h2>
        {!rows.length && <p className="text-sm text-foreground/70">You have not submitted any examination yet.</p>}
        {GROUPS.map((g) => {
          const list = rows.filter((r) => subStatus(r.status, r.zec_exams?.status).group === g.id);
          if (!list.length) return null;
          return (
            <Card key={g.id} title={`${g.title} (${list.length})`}>
              <ul className="flex flex-col divide-y divide-black/10 dark:divide-white/10">
                {list.map((r) => {
                  const st = subStatus(r.status, r.zec_exams?.status);
                  return (
                    <li key={r.id} className="py-3">
                      <Link href={`/zec/teacher/submissions/${r.id}`} className="block">
                        <span className="font-semibold underline">{r.title}</span>
                        <span className="block text-sm text-foreground/70">
                          {r.zec_subjects.name} · {r.zec_classes.name} · {r.ref_no}
                        </span>
                        <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${st.tone}`}>{st.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })}
      </div>

      <div id="schedules" className="scroll-mt-4">
        <Card title="My examination schedules">
          {scheduled.length ? (
            <ul className="flex flex-col gap-2 text-sm">
              {scheduled.map((r) => (
                <li key={r.id}>
                  <strong>{r.title}</strong> ({r.zec_classes.name}): {ghanaShow(r.zec_exams!.opens_at)} · {r.zec_exams!.duration_min} minutes
                  {r.zec_exams!.status === "draft" && <span className="text-foreground/60"> · not yet published</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">No examinations scheduled.</p>
          )}
        </Card>
      </div>

      <div id="results" className="scroll-mt-4">
        <Card title="My examination results">
          {released.length ? (
            <ul className="flex flex-col gap-2 text-sm">
              {released.map((r) => (
                <li key={r.id}>
                  <Link href={`/zec/teacher/results/${r.exam_id}`} className="font-semibold underline">
                    {r.title} ({r.zec_classes.name})
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">Results appear here after the administrator releases them.</p>
          )}
        </Card>
      </div>

      <MyComments who="teacher" id={me.id} />

      <div id="notifications" className="scroll-mt-4">
        <Card title="Notifications">
          {notes?.length ? (
            <>
              <ul className="flex flex-col gap-3">
                {notes.map((n) => (
                  <li key={n.id} className={`rounded-xl p-3 text-sm ${n.read_at ? "bg-black/5 dark:bg-white/5" : "bg-blue-50 text-blue-950"}`}>
                    <p className="font-semibold">{n.title}</p>
                    {n.body && <p className="mt-1 whitespace-pre-line">{n.body}</p>}
                    <p className="mt-1 text-xs opacity-70">
                      {ghanaShow(n.created_at)}
                      {n.link && (
                        <>
                          {" · "}
                          <Link href={n.link} className="underline">
                            Open
                          </Link>
                        </>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
              {unread > 0 && (
                <form action={teacherMarkRead} className="mt-3">
                  <button className="text-sm underline">Mark all as read</button>
                </form>
              )}
            </>
          ) : (
            <p className="text-sm">No notifications.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
