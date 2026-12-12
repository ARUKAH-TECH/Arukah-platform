import { inCatchup, lastStart } from "@/features/zec/catchup";
import { classAccess, noClass } from "@/server/zec/classView";
import type { Metadata } from "next";
import Link from "next/link";
import { db, requireLearner } from "@/server/zec/core";
import { LEVELS, myProgress } from "@/server/zec/certificates";
import { logout } from "@/features/zec/actions";
import { markNotificationsRead } from "@/features/zec/requestActions";
import { ChangePasswordForm, MyNameForm } from "@/features/zec/forms";
import { CorrectionForm, DeletionForm } from "@/features/zec/requestForms";
import { Card } from "../Card";
import { InstallZec } from "@/features/zec/ZecApp";
import { FEE_LABEL, beceDate, feePaymentsOn, feeState, feesAnnounced, monthlyFee } from "@/server/zec/fees";
import { BeceCountdown } from "@/features/zec/BeceCountdown";

const monthLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
import { payFee } from "@/features/zec/feeActions";
import { MyComments } from "@/features/zec/MyComments";

export const metadata: Metadata = { title: "My dashboard" };
export const dynamic = "force-dynamic";

type Exam = {
  id: string;
  title: string;
  opens_at: string;
  closes_at: string;
  catchup_days?: number | null;
  duration_min: number;
  status: string;
  results_status: string;
  zec_subjects: { name: string };
  zec_categories: { name: string };
  zec_classes: { name: string } | null;
};

function when(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" });
}

function ExamLine({ e, right }: { e: Exam; right: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/10 p-3 dark:border-white/10">
      <div className="min-w-0">
        <p className="font-semibold">{e.title}</p>
        <p className="text-xs text-foreground/60">
          {[e.zec_subjects.name, e.zec_classes?.name, e.zec_categories.name, `${e.duration_min} min`].filter(Boolean).join(" · ")}
        </p>
      </div>
      {right}
    </li>
  );
}

export default async function LearnerHome({ searchParams }: PageProps<"/zec/home">) {
  const me = await requireLearner();
  const access = await classAccess(me.class_id);
  const sp = await searchParams;
  const TABS = ["announcements", "exams", "results", "invite", "account"] as const;
  const tab = (TABS as readonly string[]).includes(String(sp.tab)) ? (String(sp.tab) as (typeof TABS)[number]) : "exams";
  const paidNote =
    sp.paid === "paid" ? "Payment received. Thank you!" : sp.paid === "pending" ? "Your payment is still being confirmed. Refresh this page in a minute." : sp.paid === "failed" ? "The payment did not go through. You were not charged for a month. Please try again." : "";
  const showDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" });
  const s = db();
  const now = Date.now();
  // Everything this page needs is asked for at the same time (one wait, not several).
  const [fee, feeAmount, { data: ref }, { data: examsData }, { data: attempts }, { data: notes }, { data: classes }, { data: pending }, { data: myResults }] = await Promise.all([
    feeState(me.id),
    monthlyFee(),
    s.from("zec_invite_codes").select("code").eq("owner_learner_id", me.id).eq("kind", "referral").is("revoked_at", null).maybeSingle(),
    s
      .from("zec_exams")
      .select("id, title, class_id, opens_at, closes_at, catchup_days, duration_min, status, results_status, is_trial, zec_subjects(name), zec_categories(name), zec_classes(name)")
      .in("class_id", access.allowed)
      .in("status", ["published", "closed"])
      .order("opens_at", { ascending: false })
      .limit(100),
    s.from("zec_attempts").select("exam_id, status, submitted_at").eq("learner_id", me.id),
    s.from("zec_notifications").select("id, title, body, link, created_at, read_at").eq("learner_id", me.id).order("created_at", { ascending: false }).limit(20),
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_requests").select("kind").eq("learner_id", me.id).eq("status", "pending"),
    // Results only for released examinations, read through the learner's own attempts.
    s
      .from("zec_results")
      .select("exam_id, total, max_total, pct, grade, position, zec_attempts!inner(learner_id), zec_exams!inner(title, released_at, results_status, zec_subjects(name))")
      .eq("zec_attempts.learner_id", me.id)
      .eq("zec_exams.results_status", "released")
      .order("computed_at", { ascending: false }),
  ]);
  // JHS 2 and candidates write JHS 1/JHS 2 papers too, but never see a class on them.
  // Each class has its own copy of the Try Test: show only the learner's own.
  const exams = ((examsData ?? []) as unknown as (Exam & { class_id: string; is_trial: boolean })[]).filter((e) => !e.is_trial || e.class_id === me.class_id).map((e) => (access.showClass ? e : { ...e, title: noClass(e.title), zec_classes: null }));
  const attemptOf = new Map((attempts ?? []).map((a) => [a.exam_id as string, a]));


  const released = (myResults ?? []) as unknown as {
    exam_id: string;
    total: number;
    max_total: number;
    pct: number;
    grade: string;
    position: number;
    zec_exams: { title: string; released_at: string; zec_subjects: { name: string } };
  }[];
  if (!access.showClass) for (const r of released) r.zec_exams = { ...r.zec_exams, title: noClass(r.zec_exams.title) };

  const ongoing = exams.filter((e) => attemptOf.get(e.id)?.status === "in_progress");
  // The Try Test (practice only) is shown first so a new learner sees how ZEC exams work.
  const available = exams
    .filter((e) => e.status === "published" && !attemptOf.has(e.id) && Date.parse(e.opens_at) <= now && lastStart(e) > now)
    .sort((a, b) => Number(Boolean((b as { is_trial?: boolean }).is_trial)) - Number(Boolean((a as { is_trial?: boolean }).is_trial)));
  const upcoming = exams.filter((e) => e.status === "published" && Date.parse(e.opens_at) > now).reverse();
  const completed = exams.filter((e) => ["submitted", "absent"].includes(attemptOf.get(e.id)?.status ?? ""));
  const unread = (notes ?? []).filter((n) => !n.read_at).length;
  const canStart = me.status === "approved";

  // Performance: average percentage per subject from released results.
  const bySubject = new Map<string, { sum: number; n: number }>();
  for (const r of released) {
    const k = r.zec_exams.zec_subjects.name;
    const v = bySubject.get(k) ?? { sum: 0, n: 0 };
    v.sum += Number(r.pct);
    v.n += 1;
    bySubject.set(k, v);
  }
  const subjectAvg = [...bySubject.entries()].map(([name, v]) => ({ name, avg: v.sum / v.n })).sort((a, b) => b.avg - a.avg);

  const [progress, announced, bece, { data: myClass }] = await Promise.all([
    myProgress(me.id, me.class_id),
    feesAnnounced(),
    beceDate(),
    db().from("zec_classes").select("code").eq("id", me.class_id).maybeSingle(),
  ]);
  // The BECE countdown is for the candidates (JHS 3 / B9).
  const candidate = myClass?.code === "B9";
  const { data: myCerts } = await db().from("zec_certificates").select("cert_no, period, level").eq("learner_id", me.id).eq("status", "issued").order("period", { ascending: false });
  return (
    <div className="flex flex-col gap-5">
      {/* Header card: who I am and my access status at a glance. */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b3d91] via-[#1554b8] to-[#1d6fd8] p-5 text-white shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm opacity-85">Welcome back{me.full_name ? `, ${me.full_name.split(" ")[0]}` : ""} 👋</p>
            <h1 className="font-mono text-2xl font-bold tracking-tight">{me.ziva_id}</h1>
            <p className="truncate text-sm opacity-85">
              {me.school} · {me.class_name}
            </p>
          </div>
          <form action={logout}>
            <button type="submit" className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold backdrop-blur">
              Sign out
            </button>
          </form>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {(
            [
              ["Open now", available.length + ongoing.length],
              ["Coming up", upcoming.length],
              ["Results", released.length],
            ] as const
          ).map(([l, n]) => (
            <div key={l} className="rounded-2xl bg-white/15 px-2 py-2">
              <p className="text-xl font-bold tabular-nums">{n}</p>
              <p className="text-[11px] opacity-90">{l}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 inline-block rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#0b3d91]">
          {fee.notYet || fee.exempt || fee.freeUntil ? "✅ Free Access" : `Fee status: ${FEE_LABEL[fee.status]}`}
        </p>
      </section>

      {candidate && <BeceCountdown target={bece.toISOString()} />}

      {!me.full_name && (
        <Card title="Add your name">
          <p className="mb-2 text-sm text-foreground/75">ZEC now keeps each learner&apos;s name so the Director can help you quickly if you cannot sign in.</p>
          <MyNameForm current="" />
        </Card>
      )}

      <Card title={`🏅 My consistency award: ${progress.title}`}>
        <div className="grid grid-cols-2 gap-3 text-center text-sm">
          <div className="rounded-xl bg-black/5 p-3 dark:bg-white/5">
            <p className="text-xl font-bold">{progress.examsSet ? `${progress.written}/${progress.examsSet}` : "—"}</p>
            <p className="text-xs text-foreground/70">ZEC exams written{progress.examPct !== null && ` (${progress.examPct}%)`}</p>
          </div>
          <div className="rounded-xl bg-black/5 p-3 dark:bg-white/5">
            <p className="text-xl font-bold">
              {progress.weeks}/{progress.totalWeeks}
            </p>
            <p className="text-xs text-foreground/70">weeks with practice</p>
          </div>
        </div>
        <p className="mt-3 text-sm">
          {progress.level
            ? `Well done! So far you are on track for ${LEVELS[progress.level].label}. Keep going until the end of the quarter.`
            : `To earn Bronze: write at least ${LEVELS.bronze.exams}% of your class's ZEC exams and practise in at least ${LEVELS.bronze.weeks} different weeks this quarter.`}
        </p>
      </Card>

      <InstallZec />

      {/* Main menu: big, colourful, easy to tap. */}
      <nav className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="My ZEC">
        {(
          [
            ["/zec/home?tab=exams", "exams", "📝", "Take exams", available.length + ongoing.length ? String(available.length + ongoing.length) : "", "bg-indigo-100 text-indigo-950"],
            ["/zec/learn", "learn", "📚", "Learn & practise", "", "bg-emerald-100 text-emerald-950"],
            ["/zec/home?tab=results", "results", "📊", "My results", "", "bg-amber-100 text-amber-950"],
            ["/zec/home?tab=announcements", "announcements", "📢", "Announcements", unread ? String(unread) : "", "bg-sky-100 text-sky-950"],
            ["/zec/home?tab=invite", "invite", "🎟️", "Invite a friend", "", "bg-violet-100 text-violet-950"],
            ["/zec/home?tab=account", "account", "👤", "My account", "", "bg-slate-200 text-slate-900"],
          ] as const
        ).map(([href, id, icon, label, badge, tone]) => (
          <Link
            key={id}
            href={href}
            className={`relative flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl p-3 text-center font-semibold shadow-sm transition ${
              tab === id ? "bg-[#0b3d91] text-white ring-2 ring-[#0b3d91] ring-offset-2 dark:ring-offset-zinc-950" : tone
            }`}
          >
            <span className="text-3xl" aria-hidden="true">
              {icon}
            </span>
            {label}
            {badge && <span className="absolute right-2 top-2 rounded-full bg-red-600 px-2 text-xs text-white">{badge}</span>}
          </Link>
        ))}
      </nav>

      {me.status === "inactive" && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          Your account is <strong>inactive</strong>. You can see your records, but you cannot start examinations until ZIVA reactivates your account.
        </p>
      )}

      {tab === "exams" && (
      <div id="fee" className="scroll-mt-4">
        {!announced && (fee.notYet || fee.freeUntil || fee.exempt) ? (
          <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900">✅ Free Access</p>
        ) : fee.exempt ? (
          <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900">✅ Free Access: no monthly fee for you.</p>
        ) : fee.freeUntil ? (
          <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900">
            ✅ Free Access for BECE candidates until <strong>{showDate(new Date(fee.freeUntil.getTime() - 1).toISOString())}</strong>.
          </p>
        ) : fee.notYet ? (
          <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900">
            ✅ ZEC is free until <strong>{showDate(new Date(fee.notYet.getTime() - 1).toISOString())}</strong>. From {showDate(fee.notYet.toISOString())} the fee is
            GH₵{feeAmount} per calendar month, paid here.
          </p>
        ) : (
          <Card title={`Monthly fee: ${FEE_LABEL[fee.status]}`}>
            {fee.graceEnds && (
              <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
                Grace period: you can still write examinations until <strong>{showDate(fee.graceEnds)}</strong>. Pay before then to keep access.
              </p>
            )}
            {fee.status === "pending" && (
              <p className="mb-3 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-950">Your payment is waiting to be confirmed. This usually takes a few minutes.</p>
            )}
            {paidNote && <p className="mb-3 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-950">{paidNote}</p>}
            {typeof sp.feeproblem === "string" && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{sp.feeproblem.slice(0, 200)}</p>}
            {fee.status !== "active" && fee.status !== "renewal_due" ? (
              <>
                <p className="text-sm leading-6">
                  Pay GH₵{feeAmount} for <strong>{monthLabel(fee.payFor)}</strong> (1st to last day of the month). Pay with Mobile Money (or card) through Paystack; your network sends the MoMo SMS as your
                  receipt.
                </p>
                {feePaymentsOn() ? (
                  <form action={payFee} className="mt-3">
                    <label className="mb-2 flex items-start gap-2 text-xs">
                      <input type="checkbox" name="terms" value="yes" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        I have read the{" "}
                        <a href="/zec/policies/subscription" target="_blank" className="underline">
                          subscription terms
                        </a>{" "}
                        with my parent or guardian and we agree to them.
                      </span>
                    </label>
                    <button className="w-full rounded-full bg-[#0b3d91] px-5 py-3 font-semibold text-white">Pay GH₵{feeAmount} now</button>
                  </form>
                ) : (
                  <p className="mt-3 text-sm text-amber-900">Online payment is not switched on yet. Please contact ZIVA on WhatsApp.</p>
                )}
              </>
            ) : (
              <>
                <p className="text-sm">
                  Paid until <strong>{showDate(fee.expires!)}</strong>.
                </p>
                {feePaymentsOn() && (
                  <form action={payFee} className="mt-3">
                    <label className="mb-2 flex items-start gap-2 text-xs">
                      <input type="checkbox" name="terms" value="yes" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        I have read the{" "}
                        <a href="/zec/policies/subscription" target="_blank" className="underline">
                          subscription terms
                        </a>{" "}
                        with my parent or guardian and we agree to them.
                      </span>
                    </label>
                    <button className="w-full rounded-full border border-[#0b3d91] px-5 py-2.5 text-sm font-semibold text-[#0b3d91] dark:text-white">
                      Pay for {monthLabel(fee.payFor)} early (GH₵{feeAmount})
                    </button>
                  </form>
                )}
              </>
            )}
          </Card>
        )}
      </div>

)}

      {tab === "exams" && (
      <div id="exams" className="grid scroll-mt-4 gap-5">
        {ongoing.length > 0 && (
          <Card title="▶ Ongoing examination">
            <ul className="flex flex-col gap-2">
              {ongoing.map((e) => (
                <ExamLine
                  key={e.id}
                  e={e}
                  right={
                    <Link href={`/zec/exam/${e.id}`} className="rounded-full bg-[#0b3d91] px-4 py-2 text-sm font-semibold text-white">
                      Continue
                    </Link>
                  }
                />
              ))}
            </ul>
          </Card>
        )}
        <Card title="Available now">
          {available.length === 0 ? (
            <p className="text-sm text-foreground/60">No examination is open for you right now.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {available.map((e) => (
                <ExamLine
                  key={e.id}
                  e={e}
                  right={
                    canStart ? (
                      <span className="flex flex-col items-end gap-1">
                        <Link href={`/zec/exam/${e.id}`} className="rounded-full bg-[#0b3d91] px-4 py-2 text-sm font-semibold text-white">
                          Start
                        </Link>
                        {inCatchup(e) && <span className="text-right text-[11px] font-semibold text-amber-700">Catch-up: until {when(new Date(lastStart(e)).toISOString())}</span>}
                      </span>
                    ) : (
                      <span className="text-xs text-foreground/60">Inactive</span>
                    )
                  }
                />
              ))}
            </ul>
          )}
          {available.length > 0 && <p className="mt-2 text-xs text-foreground/60">Each examination stays open until its closing time. Once you start, you get the full time.</p>}
        </Card>
        <Card title="Upcoming">
          {upcoming.length === 0 ? (
            <p className="text-sm text-foreground/60">No upcoming examinations yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {upcoming.map((e) => (
                <ExamLine key={e.id} e={e} right={<span className="text-right text-xs text-foreground/70">Opens {when(e.opens_at)}<br />Closes {when(new Date(lastStart(e)).toISOString())}</span>} />
              ))}
            </ul>
          )}
        </Card>
        <Card title="Completed">
          {completed.length === 0 ? (
            <p className="text-sm text-foreground/60">No completed examinations yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {completed.map((e) => {
                const a = attemptOf.get(e.id)!;
                return (
                  <ExamLine
                    key={e.id}
                    e={e}
                    right={
                      a.status === "absent" ? (
                        <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">Absent</span>
                      ) : (
                        <Link href={`/zec/results/${e.id}`} className="rounded-full border border-black/15 px-4 py-2 text-sm font-semibold dark:border-white/20">
                          {e.results_status === "released" ? "See results" : "View my answers"}
                        </Link>
                      )
                    }
                  />
                );
              })}
            </ul>
          )}
        </Card>
      </div>

)}

      {tab === "results" && (myCerts ?? []).length > 0 && (
        <div id="certificates" className="scroll-mt-4">
          <Card title="🏅 My certificates">
            <ul className="flex flex-col gap-2 text-sm">
              {(myCerts ?? []).map((c) => (
                <li key={c.cert_no} className="flex items-center justify-between gap-2 rounded-xl border border-black/10 p-3 dark:border-white/10">
                  <span>
                    <strong>{c.level === "gold" ? "🥇 Gold" : c.level === "silver" ? "🥈 Silver" : "🥉 Bronze"}</strong> · {c.period.replace("-", " ")}
                    <span className="block font-mono text-xs text-foreground/60">{c.cert_no}</span>
                  </span>
                  <a href={`/api/zec/certificate?no=${c.cert_no}`} className="rounded-full bg-[#0b3d91] px-4 py-2 text-xs font-semibold text-white">
                    Download
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === "results" && (
      <>
      <div id="results" className="scroll-mt-4">
        <Card title="My results and marking schemes">
          {released.length === 0 ? (
            <p className="text-sm text-foreground/60">Results appear here when ZIVA releases them for your class.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {released.map((r) => (
                <li key={r.exam_id} className="flex items-center justify-between gap-3 rounded-xl border border-black/10 p-3 dark:border-white/10">
                  <div>
                    <p className="font-semibold">{r.zec_exams.title}</p>
                    <p className="text-xs text-foreground/60">
                      {Number(r.total)}/{Number(r.max_total)} · {Number(r.pct).toFixed(1)}%{r.grade ? ` · Grade ${r.grade}` : ""} · {r.position ? `Position ${r.position}` : "not ranked"}
                    </p>
                  </div>
                  <Link href={`/zec/results/${r.exam_id}`} className="shrink-0 text-sm font-semibold underline">
                    Details
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div id="performance" className="scroll-mt-4">
        <Card title="Performance">
          {released.length === 0 ? (
            <p className="text-sm text-foreground/60">Your graphs appear after your first released result.</p>
          ) : (
            <>
              <p className="text-sm font-semibold">Percentage in each examination (oldest to newest)</p>
              <div className="mt-3 flex h-40 items-end gap-2 border-b border-l border-black/20 p-2 dark:border-white/20" role="img" aria-label="Percentages by examination">
                {[...released].reverse().map((r) => (
                  <div key={r.exam_id} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${r.zec_exams.title}: ${Number(r.pct).toFixed(1)}%`}>
                    <span className="text-[10px] font-semibold">{Math.round(Number(r.pct))}%</span>
                    <span className="w-full max-w-10 rounded-t bg-[#0b3d91]" style={{ height: `${Math.max(2, Number(r.pct)) * 1.2}px` }} />
                  </div>
                ))}
              </div>
              <p className="mt-5 text-sm font-semibold">Average by subject</p>
              <ul className="mt-2 space-y-2 text-sm">
                {subjectAvg.map((sa, i) => (
                  <li key={sa.name}>
                    <div className="flex justify-between">
                      <span>
                        {sa.name} {i === 0 && subjectAvg.length > 1 ? "💪 strongest" : i === subjectAvg.length - 1 && subjectAvg.length > 1 ? "📈 needs more practice" : ""}
                      </span>
                      <span className="font-semibold">{sa.avg.toFixed(1)}%</span>
                    </div>
                    <span className="mt-1 block h-2 rounded-full bg-black/10 dark:bg-white/10">
                      <span className="block h-full rounded-full bg-[#f2b705]" style={{ width: `${sa.avg}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-foreground/60">
                Examinations written: {completed.filter((e) => attemptOf.get(e.id)?.status === "submitted").length} · missed: {completed.filter((e) => attemptOf.get(e.id)?.status === "absent").length}
              </p>
            </>
          )}
        </Card>
      </div>

      </>
      )}

      {tab === "invite" && (
        <Card title="Invite a friend">
          {ref?.code ? (
            <>
              <p className="text-sm">Your invitation code:</p>
              <p className="mt-1 rounded-xl bg-[#0b3d91]/10 px-4 py-3 text-center font-mono text-2xl font-bold tracking-wider">{ref.code}</p>
              <p className="mt-3 text-sm">Your invite link (the code is filled in for your friend):</p>
              <p className="mt-1 break-all rounded-lg bg-black/5 p-2 font-mono text-sm dark:bg-white/10">https://zivarukah.com/zec/register?code={ref.code}</p>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Join me on ZIVA EXAMINATION CONSULT (ZEC) for JHS exams. Register here: https://zivarukah.com/zec/register?code=${ref.code}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 flex w-full items-center justify-center rounded-full bg-[#25D366] px-5 py-3 font-semibold text-white"
              >
                Share on WhatsApp
              </a>
            </>
          ) : (
            <p className="text-sm">You do not have an invitation code yet.</p>
          )}
        </Card>
      )}

      {tab === "account" && <MyComments who="learner" id={me.id} />}

      {tab === "announcements" && (
      <div id="notifications" className="scroll-mt-4">
        <Card title="Announcements">
          {(notes ?? []).length === 0 ? (
            <p className="text-sm text-foreground/60">No announcements yet.</p>
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {(notes ?? []).map((n) => (
                  <li key={n.id} className={`rounded-xl border p-3 text-sm ${n.read_at ? "border-black/10 dark:border-white/10" : "border-[#0b3d91]/40 bg-[#0b3d91]/5"}`}>
                    <p className="font-semibold">
                      {!n.read_at && <span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#0b3d91]" />}
                      {n.title}
                    </p>
                    {n.body && <p className="mt-1 text-foreground/75">{n.body}</p>}
                    <p className="mt-1 text-xs text-foreground/50">{when(n.created_at)}</p>
                    {n.link && (
                      <Link href={n.link} className="mt-1 inline-block text-xs font-semibold underline">
                        Open
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
              {unread > 0 && (
                <form action={markNotificationsRead} className="mt-3">
                  <button className="text-sm font-semibold underline">Mark all as read</button>
                </form>
              )}
            </>
          )}
        </Card>
      </div>

)}

      {tab === "account" && (
      <div id="account" className="grid scroll-mt-4 gap-5">
        <Card title="My name (private)">
          <MyNameForm current={me.full_name} />
        </Card>
        <Card title="My account">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-foreground/60">Name</dt>
            <dd className="font-semibold">{me.full_name || "not added yet"}</dd>
            <dt className="text-foreground/60">ZEC ID</dt>
            <dd className="font-mono font-semibold">{me.ziva_id}</dd>
            <dt className="text-foreground/60">School</dt>
            <dd>{me.school}</dd>
            <dt className="text-foreground/60">Class</dt>
            <dd>{me.class_name}</dd>
            <dt className="text-foreground/60">Registered</dt>
            <dd>{me.academic_year}</dd>
            <dt className="text-foreground/60">My invitation code</dt>
            <dd className="font-mono font-semibold">{ref?.code ?? "None"}</dd>
          </dl>
          <p className="mt-3 text-xs text-foreground/60">Share your invitation code with a friend who wants to join ZEC.</p>
          {(pending ?? []).length > 0 && <p className="mt-3 text-sm text-amber-800">You have {(pending ?? []).length} request(s) waiting for ZIVA.</p>}
        </Card>
        <Card title="Change password">
          <ChangePasswordForm />
        </Card>
        <Card title="Correct my details">
          <p className="mb-3 text-sm text-foreground/70">Your official details can only be changed by ZIVA. Send a request and ZIVA will check it.</p>
          <CorrectionForm classes={classes ?? []} />
        </Card>
        <Card title="Delete my account">
          <DeletionForm />
        </Card>
        <form action={logout}>
          <button type="submit" className="w-full rounded-full border border-black/15 px-4 py-3 font-semibold dark:border-white/20">
            Sign out
          </button>
        </form>
      </div>
      )}
    </div>
  );
}
