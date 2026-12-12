import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { allowedSubjects, isReviewer, requireTeacher } from "@/server/zec/teacher";

export const metadata: Metadata = { title: "Teacher" };
export const dynamic = "force-dynamic";

// Kept simple on purpose: one big "Submit questions" button; everything else is in the menu.
export default async function TeacherHome() {
  const me = await requireTeacher();
  const s = db();
  const [subjects, { data: myCode }, { count: unread }, { count: returned }] = await Promise.all([
    allowedSubjects(me.id),
    s.from("zec_invite_codes").select("code").eq("owner_teacher_id", me.id).is("revoked_at", null).maybeSingle(),
    s.from("zec_teacher_notifications").select("id", { count: "exact", head: true }).eq("teacher_id", me.id).is("read_at", null),
    s.from("zec_submissions").select("id", { count: "exact", head: true }).eq("teacher_id", me.id).in("status", ["returned", "rejected_no_scheme"]),
  ]);
  const canSubmit = me.status === "approved" && subjects.length > 0;
  const item = "flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-base hover:bg-black/5 dark:hover:bg-white/10";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{me.full_name}</h1>
          <p className="text-sm text-foreground/70">
            {me.roles.map((r) => ({ subject_teacher: "Subject Teacher", subject_reviewer: "Subject Reviewer", senior_reviewer: "Senior Subject Reviewer" })[r] ?? r).join(" · ")}
            {me.teacher_no && <span className="font-mono"> · {me.teacher_no}</span>}
          </p>
        </div>
        <details className="relative">
          <summary className="flex cursor-pointer list-none items-center gap-1 rounded-full border border-black/15 bg-white px-4 py-2 font-semibold dark:border-white/15 dark:bg-zinc-900 [&::-webkit-details-marker]:hidden">
            ☰ Menu
            {(unread ?? 0) > 0 && <span className="rounded-full bg-red-600 px-1.5 text-xs text-white">{unread}</span>}
          </summary>
          <div className="absolute right-0 z-40 mt-2 w-72 rounded-2xl border border-black/10 bg-white p-2 shadow-xl dark:border-white/10 dark:bg-zinc-900">
            <Link href="/zec/teacher/submissions" className={item}>
              <span>📋 My submissions &amp; messages</span>
              {((unread ?? 0) > 0 || (returned ?? 0) > 0) && <span className="rounded-full bg-red-600 px-2 text-xs text-white">{(unread ?? 0) || returned}</span>}
            </Link>
            {isReviewer(me) && me.status === "approved" && (
              <Link href="/zec/teacher/reviews" className={item}>
                🔎 Review submissions
              </Link>
            )}
            {me.status === "approved" && (
              <Link href="/zec/teacher/bank" className={item}>
                📚 Question bank (my subject)
              </Link>
            )}
            <Link href="/zec/teacher/contribution" className={item}>
              🏅 My contribution &amp; appreciation
            </Link>
            <Link href="/zec/teacher/policy" className={item}>
              📄 Teachers&apos; policy
            </Link>
            <Link href="/zec/teacher/monitor" className={item}>
              📡 Live monitor
            </Link>
            <Link href="/zec/teacher/results" className={item}>
              📊 Learners&apos; results
            </Link>
            <div className={`${item} flex-col items-start`}>
              <span>🎟️ My invite code for learners</span>
              {myCode && me.status === "approved" ? (
                <span className="font-mono text-lg font-bold tracking-wider">{myCode.code}</span>
              ) : (
                <span className="text-sm text-foreground/60">Not available</span>
              )}
              {myCode && me.status === "approved" && (
                <span className="break-all text-xs text-foreground/60">zivarukah.com/zec/register?code={myCode.code}</span>
              )}
            </div>
            <Link href="/zec/teacher/account" className={item}>
              👤 My account
            </Link>
          </div>
        </details>
      </div>

      {(returned ?? 0) > 0 && (
        <Link href="/zec/teacher/submissions" className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">
          ⚠️ {returned} submission(s) need your correction. Tap to open.
        </Link>
      )}

      {canSubmit ? (
        <Link
          href="/zec/teacher/submit"
          className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-3xl bg-[#0b3d91] p-6 text-center text-white shadow-lg"
        >
          <span className="text-5xl" aria-hidden="true">
            📝
          </span>
          <span className="text-2xl font-bold">Submit questions</span>
          <span className="text-sm opacity-85">Upload your question paper and marking scheme (PDF or Word)</span>
        </Link>
      ) : (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {me.status !== "approved" ? "Your account is deactivated, so you cannot submit." : "No subjects have been given to you yet."}
        </p>
      )}

      {canSubmit && (
        <Link href="/zec/teacher/questions" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-zinc-900">
          <span className="text-3xl" aria-hidden="true">
            ✍️
          </span>
          <span>
            <span className="block font-bold">Post questions to the bank</span>
            <span className="text-sm text-foreground/70">Type single questions; ZIVA puts them in exams</span>
          </span>
        </Link>
      )}

      {me.status === "approved" && subjects.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <Link href="/zec/teacher/bank" className="flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl bg-emerald-100 p-3 text-center font-semibold text-emerald-950 shadow-sm">
            <span className="text-3xl" aria-hidden="true">
              📚
            </span>
            Question bank
            <span className="text-xs font-normal">BECE, past mocks, approved and upcoming papers</span>
          </Link>
          {isReviewer(me) ? (
            <Link href="/zec/teacher/reviews" className="flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl bg-amber-100 p-3 text-center font-semibold text-amber-950 shadow-sm">
              <span className="text-3xl" aria-hidden="true">
                🔎
              </span>
              Review submissions
            </Link>
          ) : (
            <Link href="/zec/teacher/contribution" className="flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl bg-violet-100 p-3 text-center font-semibold text-violet-950 shadow-sm">
              <span className="text-3xl" aria-hidden="true">
                🏅
              </span>
              My contribution
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
