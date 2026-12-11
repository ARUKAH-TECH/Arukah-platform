import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { activateYear, addYear, renewGeneralCode, saveClass } from "@/features/zec/adminActions";
import { newFreeCode, revokeFreeCode } from "@/features/zec/feeAdminActions";
import { markAlertsRead } from "@/features/zec/requestActions";
import Link from "next/link";
import { ZecNav, box } from "./ZecNav";
import { HEARD_FROM, heardFromLabel } from "@/features/zec/heardFrom";
import { FEE_LABEL, beceDate, feeStatusCounts, type FeeStatus } from "@/server/zec/fees";
import { BeceCountdown } from "@/features/zec/BeceCountdown";
import { saveBeceDate } from "@/features/zec/feeAdminActions";
import { openMonitorLearner, openMonitorTeacher } from "@/features/zec/monitorActions";

export const metadata: Metadata = { title: "ZEC" };
export const dynamic = "force-dynamic";

export default async function ZecOverview() {
  const admin = await requireAdmin();
  const s = db();
  const [{ data: years }, { data: classes }, { data: general }, { data: learners }, { data: alerts }, { count: requests }, { data: examRows }, { data: teacherRows }] = await Promise.all([
    s.from("zec_academic_years").select("id, label, is_active, activated_at").order("label", { ascending: false }),
    s.from("zec_classes").select("id, code, name, is_active").order("sort"),
    s.from("zec_invite_codes").select("code, zec_academic_years(label)").eq("kind", "general").is("revoked_at", null).maybeSingle(),
    s.from("zec_learners").select("status, class_id, heard_from").eq("is_monitor", false),
    s.from("zec_admin_alerts").select("id, message, created_at").is("read_at", null).order("created_at", { ascending: false }).limit(20),
    s.from("zec_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    s
      .from("zec_exams")
      .select("id, title, status, results_status, zec_classes(name), zec_subjects(name), zec_attempts(status), zec_results(pct, grade, total)")
      .in("status", ["published", "closed"])
      .order("opens_at", { ascending: false })
      .limit(30),
    s.from("zec_teachers").select("heard_from, status, roles").eq("is_monitor", false),
  ]);
  const [bece, feeCounts, { data: subRows }, { data: monthPays }] = await Promise.all([
    beceDate(),
    feeStatusCounts(),
    s.from("zec_submissions").select("status"),
    s.from("zec_fee_payments").select("amount_ghs, status, paid_at, created_at").gte("created_at", new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString()),
  ]);
  const tCount = (st: string) => (teacherRows ?? []).filter((t) => t.status === st).length;
  const reviewers = (teacherRows ?? []).filter((t) => t.status === "approved" && ((t.roles as string[] | null) ?? []).some((r) => r !== "subject_teacher")).length;
  const sCount = (...st: string[]) => (subRows ?? []).filter((x) => st.includes(x.status)).length;
  const monthRevenue = (monthPays ?? []).filter((p) => p.status === "success").reduce((n, p) => n + Number(p.amount_ghs), 0);
  const monthWaiting = (monthPays ?? []).filter((p) => p.status === "pending").length;
  const exams = (examRows ?? []) as unknown as {
    id: string;
    title: string;
    status: string;
    results_status: string;
    zec_classes: { name: string };
    zec_subjects: { name: string };
    zec_attempts: { status: string }[];
    zec_results: { pct: number; grade: string; total: number }[];
  }[];
  const awaitingApproval = exams.filter((e) => e.status === "closed" && e.results_status === "hidden").length;
  const awaitingRelease = exams.filter((e) => e.results_status === "approved").length;
  const releasedResults = exams.filter((e) => e.results_status === "released").flatMap((e) => e.zec_results.map((r) => ({ ...r, subject: e.zec_subjects.name })));
  const gradeCount = new Map<string, number>();
  for (const r of releasedResults) gradeCount.set(r.grade || "—", (gradeCount.get(r.grade || "—") ?? 0) + 1);
  const subjectAvg = [...new Set(releasedResults.map((r) => r.subject))].map((name) => {
    const v = releasedResults.filter((r) => r.subject === name).map((r) => Number(r.pct));
    return { name, avg: v.reduce((a, b) => a + b, 0) / v.length };
  });
  const activeYear = (years ?? []).find((y) => y.is_active);
  const count = (st: string) => (learners ?? []).filter((l) => l.status === st).length;
  const stats = [
    { label: "Pending", n: count("pending") },
    { label: "Active", n: count("approved") },
    { label: "Inactive", n: count("inactive") },
    { label: "Suspended", n: count("suspended") },
    { label: "Rejected", n: count("rejected") },
  ];
  const heardKeys = [...HEARD_FROM.map(([k]) => k as string), ""];
  const heard = heardKeys
    .map((k) => ({
      label: heardFromLabel(k),
      learners: (learners ?? []).filter((l) => (l.heard_from ?? "") === k).length,
      teachers: (teacherRows ?? []).filter((t) => (t.heard_from ?? "") === k).length,
    }))
    .filter((h) => h.learners + h.teachers > 0);
  const gen = general as unknown as { code: string; zec_academic_years: { label: string } } | null;

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📝 ZIVA EXAMINATION CONSULT</h1>
      <p className="mt-1 text-sm text-foreground/60">Learners, applications and invitation codes for zec.zivarukah.com.</p>
      <ZecNav active="overview" />

      {(alerts ?? []).length > 0 && (
        <section className="mt-6 rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 text-amber-950">
          <h2 className="font-semibold">⚠️ Alerts</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {(alerts ?? []).map((a) => (
              <li key={a.id}>{a.message}</li>
            ))}
          </ul>
          <form action={markAlertsRead} className="mt-2">
            <button className="text-sm font-semibold underline">Mark as seen</button>
          </form>
        </section>
      )}
      {(requests ?? 0) > 0 && (
        <p className="mt-4 text-sm">
          <Link href="/admin/zec/requests" className="font-semibold underline">
            {requests} learner request(s) waiting
          </Link>
        </p>
      )}

      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((st) => (
          <li key={st.label} className={box}>
            <p className="text-2xl font-bold tabular-nums">{st.n}</p>
            <p className="text-sm text-foreground/60">{st.label}</p>
          </li>
        ))}
      </ul>

      <section className={`${box} mt-6`}>
        <div className="mb-3 flex flex-wrap gap-2">
          <form action={openMonitorLearner}>
            <button className={primaryButtonClasses}>🎓 Open learner view (Justice)</button>
          </form>
          <form action={openMonitorTeacher}>
            <button className={primaryButtonClasses}>👩🏾‍🏫 Open teacher view (Zivarukah)</button>
          </form>
        </div>
        <p className="mb-3 text-xs text-foreground/60">
          Your own monitoring accounts. They are not counted as learners or teachers and never appear in rankings, certificates or appreciation.
        </p>
        <BeceCountdown target={bece.toISOString()} compact />
        <form action={saveBeceDate} className="mt-2 flex flex-wrap items-end gap-2 text-sm">
          <label>
            First day of BECE 2027 (candidates see the countdown)
            <input name="date" type="date" defaultValue={bece.toISOString().slice(0, 10)} className={`${fieldClasses} max-w-[12rem]`} />
          </label>
          <button className={secondaryButtonClasses}>Save</button>
        </form>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Director&apos;s summary</h2>
        <div className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="font-semibold">Learners by fee status</p>
            <ul className="mt-1">
              {(Object.keys(FEE_LABEL) as FeeStatus[]).map((k) => (
                <li key={k}>
                  {FEE_LABEL[k]}: <strong>{feeCounts[k]}</strong>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-semibold">Teachers</p>
            <ul className="mt-1">
              <li>
                Applications waiting: <strong>{tCount("pending")}</strong> · more information asked: <strong>{tCount("info_requested")}</strong>
              </li>
              <li>
                Active: <strong>{tCount("approved")}</strong> (reviewers: {reviewers}) · deactivated: {tCount("deactivated")} · rejected: {tCount("rejected")}
              </li>
            </ul>
            <p className="mt-3 font-semibold">Teacher examinations</p>
            <ul className="mt-1">
              <li>
                Waiting for review: <strong>{sCount("pending_review", "resubmitted")}</strong> · missing marking scheme: {sCount("rejected_no_scheme")}
              </li>
              <li>
                Returned for correction: {sCount("returned")} · rejected: {sCount("rejected")} · approved: {sCount("approved", "scheduled")}
              </li>
            </ul>
            <p className="mt-3 font-semibold">This month&apos;s money</p>
            <p className="mt-1">
              Confirmed: <strong>GH₵{monthRevenue.toFixed(2)}</strong> · payments not finished: {monthWaiting} ·{" "}
              <Link href="/admin/zec/appreciation" className="underline">
                Finance &amp; teacher appreciation
              </Link>
            </p>
          </div>
        </div>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Where they heard about ZEC</h2>
        {heard.length === 0 ? (
          <p className="mt-2 text-sm text-foreground/60">No answers yet.</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-foreground/60">
                <th className="py-1 pr-2">Place</th>
                <th className="pr-2">Learners</th>
                <th className="pr-2">Teachers</th>
              </tr>
            </thead>
            <tbody>
              {heard.map((h) => (
                <tr key={h.label} className="border-t border-black/5 dark:border-white/10">
                  <td className="py-1 pr-2">{h.label}</td>
                  <td className="pr-2 tabular-nums">{h.learners}</td>
                  <td className="pr-2 tabular-nums">{h.teachers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Examinations and results</h2>
        <p className="mt-1 text-sm">
          <strong>{awaitingApproval}</strong> awaiting approval · <strong>{awaitingRelease}</strong> approved, awaiting release
        </p>
        {exams.length === 0 ? (
          <p className="mt-2 text-sm text-foreground/60">No published examinations yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-foreground/60">
                  <th className="py-1 pr-2">Examination</th>
                  <th className="pr-2">Wrote</th>
                  <th className="pr-2">Absent</th>
                  <th className="pr-2">Highest %</th>
                  <th className="pr-2">Lowest %</th>
                  <th className="pr-2">Average %</th>
                  <th className="pr-2">50%+</th>
                </tr>
              </thead>
              <tbody>
                {exams.map((e) => {
                  const p = e.zec_results.map((r) => Number(r.pct));
                  const has = p.length > 0;
                  return (
                    <tr key={e.id} className="border-t border-black/5 dark:border-white/10">
                      <td className="py-1 pr-2">
                        <Link href={`/admin/zec/marking/${e.id}`} className="underline">
                          {e.title}
                        </Link>{" "}
                        <span className="text-xs text-foreground/60">
                          {e.zec_classes.name} · {e.zec_subjects.name}
                        </span>
                      </td>
                      <td className="pr-2">{e.zec_attempts.filter((a) => a.status !== "absent").length}</td>
                      <td className="pr-2">{e.zec_attempts.filter((a) => a.status === "absent").length}</td>
                      <td className="pr-2">{has ? Math.max(...p).toFixed(1) : "—"}</td>
                      <td className="pr-2">{has ? Math.min(...p).toFixed(1) : "—"}</td>
                      <td className="pr-2">{has ? (p.reduce((a, b) => a + b, 0) / p.length).toFixed(1) : "—"}</td>
                      <td className="pr-2">{has ? `${Math.round((p.filter((x) => x >= 50).length / p.length) * 100)}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-1 text-xs text-foreground/60">Percentages come from approved or released results. &quot;50%+&quot; is the share of learners scoring 50% or more.</p>
          </div>
        )}
        {subjectAvg.length > 0 && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-sm font-semibold">Average by subject (released)</p>
              <ul className="mt-2 space-y-2 text-sm">
                {subjectAvg.map((sa) => (
                  <li key={sa.name}>
                    <span className="flex justify-between">
                      <span>{sa.name}</span>
                      <span className="font-semibold">{sa.avg.toFixed(1)}%</span>
                    </span>
                    <span className="mt-1 block h-2 rounded-full bg-black/10 dark:bg-white/10">
                      <span className="block h-full rounded-full bg-[#0b3d91]" style={{ width: `${sa.avg}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold">Grade distribution (released)</p>
              <ul className="mt-2 space-y-1 text-sm">
                {[...gradeCount.entries()].map(([g, n]) => (
                  <li key={g} className="flex items-center gap-2">
                    <span className="w-8 font-semibold">{g}</span>
                    <span className="h-3 rounded bg-[#f2b705]" style={{ width: `${(n / releasedResults.length) * 100}%` }} />
                    <span className="text-xs">{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        <p className="mt-4 flex flex-wrap gap-3 text-sm">
          <a href="/api/zec/export?type=subjects&format=xlsx" className="underline">
            Subject report (Excel)
          </a>
          <a href="/api/zec/export?type=subjects&format=pdf" className="underline">
            Subject report (PDF)
          </a>
          {activeYear && (
            <>
              <a href={`/api/zec/export?type=year&year=${activeYear.id}&format=xlsx`} className="underline">
                {activeYear.label} summary (Excel)
              </a>
              <a href={`/api/zec/export?type=year&year=${activeYear.id}&format=pdf`} className="underline">
                {activeYear.label} summary (PDF)
              </a>
            </>
          )}
        </p>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">General registration code</h2>
        {gen ? (
          <>
            <p className="mt-2 font-mono text-2xl font-bold tracking-wider">{gen.code}</p>
            <p className="text-sm text-foreground/60">For {gen.zec_academic_years.label}. Share it with new learners; it stops working when a new year is activated.</p>
            <form action={renewGeneralCode} className="mt-3">
              <button className={secondaryButtonClasses}>Replace with a new code</button>
            </form>
          </>
        ) : (
          <p className="mt-2 text-sm text-foreground/70">No active academic year. Add one below and activate it to get a general code.</p>
        )}
      </section>

      <FreeCodes />

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Academic years</h2>
        <ul className="mt-3 divide-y divide-black/5 dark:divide-white/10">
          {(years ?? []).map((y) => (
            <li key={y.id} className="flex items-center justify-between gap-3 py-2">
              <span className="font-medium">
                {y.label} {y.is_active && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">Active</span>}
              </span>
              {!y.is_active && (
                <form action={activateYear}>
                  <input type="hidden" name="id" value={y.id} />
                  <button className={secondaryButtonClasses}>Activate</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        <form action={addYear} className="mt-3 flex items-end gap-2">
          <label className="flex-1 text-sm">
            New academic year
            <input name="label" placeholder="2026/2027" pattern="\d{4}/\d{4}" required className={fieldClasses} />
          </label>
          <button className={primaryButtonClasses}>Add</button>
        </form>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Classes</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {(classes ?? []).map((c) => (
            <li key={c.id}>
              <span className="font-mono font-semibold">{c.code}</span> · {c.name} · {(learners ?? []).filter((l) => l.class_id === c.id && l.status !== "rejected").length} learners
            </li>
          ))}
        </ul>
        <form action={saveClass} className="mt-3 grid grid-cols-[6rem_1fr_auto] items-end gap-2">
          <label className="text-sm">
            Code
            <input name="code" placeholder="B7" required className={fieldClasses} />
          </label>
          <label className="text-sm">
            Name
            <input name="name" placeholder="JHS 1 (B7)" required className={fieldClasses} />
          </label>
          <button className={primaryButtonClasses}>Save</button>
        </form>
        <p className="mt-2 text-xs text-foreground/60">Using an existing code renames that class.</p>
      </section>
    </AdminShell>
  );
}

/** Special invitation codes (PS = Paradise Hope). From fees start these learners pay like everyone else. */
async function FreeCodes() {
  const { data } = await db().from("zec_invite_codes").select("id, code, label, created_at").eq("kind", "free").is("revoked_at", null).order("created_at");
  const { data: used } = await db().from("zec_learners").select("invite_code_id").not("invite_code_id", "is", null);
  const count = (id: string) => (used ?? []).filter((u) => u.invite_code_id === id).length;
  return (
    <section className={`${box} mt-6`}>
      <h2 className="font-semibold">Special codes (PS = Paradise Hope)</h2>
      <p className="mt-1 text-sm text-foreground/70">
        PS is the Paradise Hope School code: those learners get PS numbers. From the start date set in Fees, everybody pays monthly, Paradise
        included. Only the BECE free group (and learners you mark free) do not pay.
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {(data ?? []).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 p-3 dark:border-white/10">
            <span>
              <span className="font-mono text-lg font-bold tracking-wider">{c.code}</span> · {c.label} · {count(c.id)} learners
            </span>
            <form action={revokeFreeCode}>
              <input type="hidden" name="id" value={c.id} />
              <button className={secondaryButtonClasses}>Stop this code</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={newFreeCode} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          For (school or group)
          <input name="label" required defaultValue={(data ?? []).length ? "" : "Paradise Hope School"} className={fieldClasses} />
        </label>
        <button className={primaryButtonClasses}>Make a free code</button>
      </form>
    </section>
  );
}
