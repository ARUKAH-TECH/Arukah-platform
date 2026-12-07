import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ActionForm } from "@/features/zec/ActionForm";
import { decideTeacher, resetTeacherPassword, setTeacherActive, setTeacherSubjects } from "@/features/zec/teacherAdminActions";
import { subStatus } from "@/features/zec/submissionStatus";
import { deleteTeacher } from "@/features/zec/deleteActions";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC teachers" };
export const dynamic = "force-dynamic";

type T = { id: string; teacher_no: string | null; application_no: string; full_name: string; school: string; email: string; wanted_subjects: string; status: string; created_at: string };

export default async function ZecTeachers() {
  const admin = await requireAdmin();
  const s = db();
  const [{ data: teachers }, { data: subjects }, { data: links }, { data: subs }] = await Promise.all([
    s.from("zec_teachers").select("id, teacher_no, application_no, full_name, school, email, wanted_subjects, status, created_at").order("created_at", { ascending: false }),
    s.from("zec_subjects").select("id, name, status, maths_science").neq("status", "archived").order("name"),
    s.from("zec_teacher_subjects").select("teacher_id, subject_id"),
    s.from("zec_submissions").select("id, teacher_id, title, status, ref_no, zec_exams!zec_submissions_exam_id_fkey(status)").neq("status", "draft").order("created_at", { ascending: false }),
  ]);
  const all = (teachers ?? []) as T[];
  const pending = all.filter((t) => t.status === "pending");
  const others = all.filter((t) => t.status !== "pending");
  const mine = (id: string) => new Set((links ?? []).filter((l) => l.teacher_id === id).map((l) => l.subject_id));
  const active = (subjects ?? []).filter((x) => x.status === "active");

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">👩🏾‍🏫 ZEC teachers</h1>
      <ZecNav active="teachers" />
      <p className="mt-4 text-sm leading-6 text-foreground/75">
        Teachers apply at <strong>zivarukah.com/zec/teacher/apply</strong> and tick their subjects. You only approve or reject: approved teachers get the
        subjects they ticked. You can still change a teacher&apos;s subjects below. Mathematics and Integrated Science teachers can submit for both.
      </p>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Applications waiting ({pending.length})</h2>
        {!pending.length && <p className="mt-2 text-sm text-foreground/70">None.</p>}
        <ul className="mt-3 flex flex-col gap-4">
          {pending.map((t) => (
            <li key={t.id} className="rounded-xl border border-black/10 p-3 dark:border-white/10">
              <p className="font-semibold">
                {t.full_name} <span className="font-mono text-xs">{t.application_no}</span>
              </p>
              <p className="text-sm">
                {t.school} · {t.email} · applied {when(t.created_at)}
              </p>
              <p className="text-sm">Subjects ticked: {t.wanted_subjects} (given automatically when you approve)</p>
              <form action={decideTeacher} className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={t.id} />
                <input name="note" placeholder="Note (optional)" className={`${fieldClasses} mt-0 max-w-xs`} />
                <button name="decision" value="approved" className={primaryButtonClasses}>
                  Approve
                </button>
                <button name="decision" value="rejected" className={secondaryButtonClasses}>
                  Reject
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Teachers ({others.length})</h2>
        <ul className="mt-3 flex flex-col gap-5">
          {others.map((t) => {
            const has = mine(t.id);
            const theirs = (subs ?? []).filter((x) => x.teacher_id === t.id);
            return (
              <li key={t.id} className="rounded-xl border border-black/10 p-3 dark:border-white/10">
                <p className="font-semibold">
                  {t.full_name}{t.teacher_no && <span className="font-mono text-sm"> · {t.teacher_no}</span>}{" "}
                  <span className={`rounded-full px-2 py-0.5 text-xs ${t.status === "approved" ? "bg-green-100 text-green-900" : "bg-red-100 text-red-900"}`}>
                    {t.status === "approved" ? "active" : t.status}
                  </span>
                </p>
                <p className="text-sm">
                  {t.school} · {t.email}
                </p>
                {t.status !== "rejected" && (
                  <>
                    <form action={setTeacherSubjects} className="mt-3">
                      <input type="hidden" name="id" value={t.id} />
                      <p className="text-sm font-semibold">Subjects</p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {active.map((x) => (
                          <label key={x.id} className="flex items-center gap-1 rounded-full border border-black/15 px-3 py-1 text-sm dark:border-white/15">
                            <input type="checkbox" name="subject" value={x.id} defaultChecked={has.has(x.id)} /> {x.name}
                          </label>
                        ))}
                        {!active.length && <span className="text-sm text-foreground/70">Activate subjects first in Subjects &amp; grades.</span>}
                      </div>
                      <button className={`${secondaryButtonClasses} mt-2`}>Save subjects</button>
                    </form>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <form action={setTeacherActive}>
                        <input type="hidden" name="id" value={t.id} />
                        <input type="hidden" name="active" value={t.status === "approved" ? "0" : "1"} />
                        <button className={secondaryButtonClasses}>{t.status === "approved" ? "Deactivate" : "Activate again"}</button>
                      </form>
                    </div>
                    <ActionForm action={resetTeacherPassword} submit="Make a temporary password" className="mt-3 text-sm" buttonClass={`${secondaryButtonClasses} mt-1`}>
                      <input type="hidden" name="id" value={t.id} />
                    </ActionForm>
                  </>
                )}
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-red-700">Delete this teacher</summary>
                  <ActionForm action={deleteTeacher} submit="Delete" className="mt-2 flex flex-col gap-1" buttonClass="self-start rounded-full border border-red-400 px-4 py-1.5 font-semibold text-red-700">
                    <input type="hidden" name="id" value={t.id} />
                    <label>
                      Type DELETE to remove {t.full_name}. Their approved questions and examinations stay in the bank.
                      <input name="confirm" autoComplete="off" className={fieldClasses} />
                    </label>
                  </ActionForm>
                </details>
                {theirs.length > 0 && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer font-semibold">Submissions ({theirs.length})</summary>
                    <ul className="mt-2 flex flex-col gap-1">
                      {theirs.map((x) => (
                        <li key={x.id}>
                          <Link href={`/admin/zec/submissions/${x.id}`} className="underline">
                            {x.title}
                          </Link>{" "}
                          · {subStatus(x.status, (x.zec_exams as unknown as { status: string } | null)?.status).label}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </AdminShell>
  );
}
