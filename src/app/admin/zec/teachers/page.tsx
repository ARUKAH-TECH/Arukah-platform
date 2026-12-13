import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ActionForm } from "@/features/zec/ActionForm";
import { askTeacherForInfo, decideTeacher, resendWelcome, resetTeacherPassword, setTeacherActive, setTeacherSubjects } from "@/features/zec/teacherAdminActions";
import { ROLE_LABEL } from "@/features/zec/teacherPolicy";
import { resendAppointment, setTeacherRoles } from "@/features/zec/reviewActions";
import { subStatus } from "@/features/zec/submissionStatus";
import { deleteTeacher } from "@/features/zec/deleteActions";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC teachers" };
export const dynamic = "force-dynamic";

type T = {
  id: string;
  teacher_no: string | null;
  application_no: string;
  full_name: string;
  school: string;
  email: string;
  wanted_subjects: string;
  status: string;
  created_at: string;
  qualification: string;
  experience_years: number | null;
  classes: string;
  preferred_role: string;
  info_request: string;
  info_requested_at: string | null;
  info_response: string;
  info_answered_at: string | null;
  roles: string[] | null;
};
type Acc = { user_id: string; policy_version: string; signature: string; accepted_at: string };
type Mail = { to_email: string; subject: string; ok: boolean; error: string; sent_at: string };

export default async function ZecTeachers() {
  const admin = await requireAdmin();
  const s = db();
  const [{ data: teachers }, { data: subjects }, { data: links }, { data: subs }, { data: accs }, { data: mails }] = await Promise.all([
    s
      .from("zec_teachers")
      .select(
        "id, teacher_no, application_no, full_name, school, email, wanted_subjects, status, created_at, qualification, experience_years, classes, preferred_role, info_request, info_requested_at, info_response, info_answered_at, roles",
      )
      .eq("is_monitor", false)
      .order("created_at", { ascending: false }),
    s.from("zec_subjects").select("id, name, status, maths_science").neq("status", "archived").order("name"),
    s.from("zec_teacher_subjects").select("teacher_id, subject_id"),
    s.from("zec_submissions").select("id, teacher_id, title, status, ref_no, zec_exams!zec_submissions_exam_id_fkey(status)").neq("status", "draft").order("created_at", { ascending: false }),
    s.from("zec_policy_acceptances").select("user_id, policy_version, signature, accepted_at").eq("user_kind", "teacher").order("accepted_at", { ascending: false }),
    s.from("zec_email_log").select("to_email, subject, ok, error, sent_at").order("sent_at", { ascending: false }).limit(30),
  ]);
  const signed = new Map<string, Acc>();
  for (const a of (accs ?? []) as Acc[]) if (!signed.has(a.user_id)) signed.set(a.user_id, a);
  const all = (teachers ?? []) as T[];
  const pending = all.filter((t) => t.status === "pending" || t.status === "info_requested");
  const others = all.filter((t) => t.status !== "pending" && t.status !== "info_requested");
  const mine = (id: string) => new Set((links ?? []).filter((l) => l.teacher_id === id).map((l) => l.subject_id));
  const active = (subjects ?? []).filter((x) => x.status === "active");

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">👩🏾‍🏫 ZEC teachers</h1>
      <ZecNav active="teachers" />
      <p className="mt-4 text-sm leading-6 text-foreground/75">
        Teachers apply at <strong>zivarukah.com/zec/teacher/apply</strong>, read and sign the teachers&apos; policy, and choose one subject. You approve,
        reject or ask for more information; every decision is emailed to the applicant. Approved teachers get the subject they chose. You can still change a teacher&apos;s subjects below. Mathematics and Integrated Science teachers can submit for both.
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
              <p className="text-sm">
                Subject: <strong>{t.wanted_subjects}</strong> (given when you approve) · Classes: {t.classes || "not given"}
              </p>
              <p className="text-sm">
                Qualification: {t.qualification || "not given"} · Experience: {t.experience_years ?? "?"} years · Prefers: {ROLE_LABEL[t.preferred_role] ?? t.preferred_role}
              </p>
              <p className="text-xs text-foreground/70">
                {signed.get(t.id)
                  ? `Policy version ${signed.get(t.id)!.policy_version} signed "${signed.get(t.id)!.signature}" on ${when(signed.get(t.id)!.accepted_at)}`
                  : "Applied before the policy step (no signature on record)"}
              </p>
              {t.status === "info_requested" && (
                <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-950">
                  You asked ({when(t.info_requested_at)}): {t.info_request} — waiting for the applicant&apos;s answer.
                </p>
              )}
              {t.info_response && t.status === "pending" && (
                <p className="mt-2 rounded-lg bg-blue-50 p-2 text-sm text-blue-950">
                  You asked: {t.info_request}
                  <br />
                  <strong>Answer ({when(t.info_answered_at)}):</strong> {t.info_response}
                </p>
              )}
              <form action={decideTeacher} className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={t.id} />
                <input name="note" placeholder="Internal note (never emailed)" className={`${fieldClasses} mt-0 max-w-xs`} />
                <button name="decision" value="approved" className={primaryButtonClasses}>
                  Approve
                </button>
                <button name="decision" value="rejected" className={secondaryButtonClasses}>
                  Reject
                </button>
              </form>
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer font-semibold">Ask for more information</summary>
                <ActionForm action={askTeacherForInfo} submit="Send the request by email" className="mt-2 flex flex-col gap-1" buttonClass={`${secondaryButtonClasses} self-start`}>
                  <input type="hidden" name="id" value={t.id} />
                  <textarea name="question" rows={3} maxLength={1000} placeholder="What do you need to know?" className={fieldClasses} />
                </ActionForm>
              </details>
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
                  <span className="text-xs font-normal text-foreground/70">{(t.roles ?? ["subject_teacher"]).map((r) => ROLE_LABEL[r] ?? r).join(", ")}</span>{" "}
                  <span className={`rounded-full px-2 py-0.5 text-xs ${t.status === "approved" ? "bg-green-100 text-green-900" : "bg-red-100 text-red-900"}`}>
                    {t.status === "approved" ? "active" : t.status}
                  </span>
                </p>
                <p className="text-sm">
                  {t.school} · {t.email}
                </p>
                {t.status !== "rejected" && (
                  <ActionForm action={resetTeacherPassword} submit="🔑 Reset password" className="mt-2 text-sm" buttonClass={secondaryButtonClasses}>
                    <input type="hidden" name="id" value={t.id} />
                  </ActionForm>
                )}
                {t.status === "approved" && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <ActionForm action={resendWelcome} submit="📧 Send welcome email" className="text-sm" buttonClass={secondaryButtonClasses}>
                      <input type="hidden" name="id" value={t.id} />
                    </ActionForm>
                    {((t.roles as string[] | null) ?? []).some((r) => r !== "subject_teacher") && (
                      <ActionForm action={resendAppointment} submit="📧 Send role email" className="text-sm" buttonClass={secondaryButtonClasses}>
                        <input type="hidden" name="id" value={t.id} />
                      </ActionForm>
                    )}
                  </div>
                )}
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
                    <form action={setTeacherRoles} className="mt-3">
                      <input type="hidden" name="id" value={t.id} />
                      <p className="text-sm font-semibold">Roles (a teacher holds more than one role only if you tick it)</p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {Object.entries(ROLE_LABEL).map(([v, l]) => (
                          <label key={v} className="flex items-center gap-1 rounded-full border border-black/15 px-3 py-1 text-sm dark:border-white/15">
                            <input type="checkbox" name="role" value={v} defaultChecked={(t.roles ?? ["subject_teacher"]).includes(v)} /> {l}
                          </label>
                        ))}
                      </div>
                      <button className={`${secondaryButtonClasses} mt-2`}>Save roles</button>
                    </form>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <form action={setTeacherActive}>
                        <input type="hidden" name="id" value={t.id} />
                        <input type="hidden" name="active" value={t.status === "approved" ? "0" : "1"} />
                        <button className={secondaryButtonClasses}>{t.status === "approved" ? "Deactivate" : "Activate again"}</button>
                      </form>
                    </div>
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
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Emails sent to teachers (last 30)</h2>
        {!mails?.length && <p className="mt-2 text-sm text-foreground/70">None yet.</p>}
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {((mails ?? []) as Mail[]).map((m, i) => (
            <li key={i}>
              {m.ok ? "✅" : "❌"} {when(m.sent_at)} · {m.to_email} · {m.subject}
              {!m.ok && <span className="text-red-700"> — not sent: {m.error}</span>}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
