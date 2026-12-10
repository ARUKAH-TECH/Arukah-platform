import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { ActionForm } from "@/features/zec/ActionForm";
import { issueCertificates, revokeCertificate } from "@/features/zec/certificateActions";
import { LEVELS, candidates, currentPeriod, periodTitle, previousPeriod } from "@/server/zec/certificates";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC certificates" };
export const dynamic = "force-dynamic";

const BADGE: Record<string, string> = { gold: "bg-yellow-100 text-yellow-900", silver: "bg-slate-200 text-slate-900", bronze: "bg-orange-100 text-orange-900" };

export default async function Certificates({ searchParams }: PageProps<"/admin/zec/certificates">) {
  const admin = await requireAdmin();
  const q = String((await searchParams).period ?? "");
  const period = /^\d{4}-Q[1-4]$/.test(q) ? q : previousPeriod();
  const list = await candidates(period);
  const qualify = list.filter((c) => c.level && !c.issued);
  const issued = list.filter((c) => c.issued);
  const [y, n] = [Number(period.slice(0, 4)), Number(period.slice(6))];
  const prev = n === 1 ? `${y - 1}-Q4` : `${y}-Q${n - 1}`;
  const next = n === 4 ? `${y + 1}-Q1` : `${y}-Q${n + 1}`;
  const running = period === currentPeriod();

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">🏅 Certificates of consistency</h1>
      <ZecNav active="certificates" />
      <nav className="mt-4 flex items-center gap-3 text-sm">
        <a href={`?period=${prev}`} className="underline">
          ← {prev}
        </a>
        <strong className="text-lg">
          {period}: {periodTitle(period)}
        </strong>
        <a href={`?period=${next}`} className="underline">
          {next} →
        </a>
      </nav>
      <p className="mt-3 rounded-lg bg-black/5 p-3 text-sm dark:bg-white/5">
        Every quarter. 🥇 Gold: {LEVELS.gold.exams}%+ of their class&apos;s ZEC examinations written and practice in {LEVELS.gold.weeks}+ weeks · 🥈 Silver:{" "}
        {LEVELS.silver.exams}% and {LEVELS.silver.weeks} weeks · 🥉 Bronze: {LEVELS.bronze.exams}% and {LEVELS.bronze.weeks} weeks. With no examinations for a
        class in the quarter, practice alone counts. Nothing is issued until you approve it. Learners need a name on their account.
        {running && <strong> This quarter is still running: wait until it ends before issuing.</strong>}
      </p>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Qualify and not yet issued ({qualify.length})</h2>
        {!qualify.length && <p className="mt-2 text-sm text-foreground/60">Nobody yet.</p>}
        {qualify.length > 0 && (
          <ActionForm action={issueCertificates} submit="Issue certificates to the ticked learners" className="mt-3 flex flex-col gap-2" buttonClass={`${primaryButtonClasses} self-start`}>
            <input type="hidden" name="period" value={period} />
            {qualify.map((c) => (
              <label key={c.learnerId} className="flex items-start gap-3 rounded-lg border border-black/10 p-2 text-sm dark:border-white/10">
                <input type="checkbox" name="learner" value={c.learnerId} defaultChecked={Boolean(c.name)} disabled={!c.name} className="mt-1 h-5 w-5" />
                <span>
                  <span className={`mr-1 rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[c.level!]}`}>{LEVELS[c.level!].label}</span>
                  <strong>{c.name || "⚠️ no name yet"}</strong> · <span className="font-mono">{c.zivaId}</span> · {c.school} · {c.className}
                  <span className="block text-xs text-foreground/70">
                    Exams {c.examsWritten}/{c.examsSet}
                    {c.examPct !== null && ` (${c.examPct}%)`} · practice weeks {c.weeks}/{c.totalWeeks}
                  </span>
                </span>
              </label>
            ))}
          </ActionForm>
        )}
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Issued ({issued.length})</h2>
        <ul className="mt-2 flex flex-col gap-2 text-sm">
          {issued.map((c) => (
            <li key={c.learnerId} className="rounded-lg border border-black/10 p-2 dark:border-white/10">
              <span className={`mr-1 rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[c.issued!.level]}`}>{LEVELS[c.issued!.level as keyof typeof LEVELS]?.label}</span>
              {c.name} · <span className="font-mono">{c.zivaId}</span> · <span className="font-mono">{c.issued!.cert_no}</span>
              {c.issued!.status === "revoked" ? (
                <strong className="text-red-700"> · revoked</strong>
              ) : (
                <>
                  {" "}
                  ·{" "}
                  <a href={`/api/zec/certificate?no=${c.issued!.cert_no}`} className="underline">
                    PDF
                  </a>
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-red-700">Revoke</summary>
                    <ActionForm action={revokeCertificate} submit="Revoke" className="mt-1 flex gap-1" buttonClass={secondaryButtonClasses}>
                      <input type="hidden" name="cert_no" value={c.issued!.cert_no} />
                      <input name="reason" required placeholder="Reason" className={`${fieldClasses} mt-0`} />
                    </ActionForm>
                  </details>
                </>
              )}
            </li>
          ))}
          {!issued.length && <li className="text-foreground/60">None yet.</li>}
        </ul>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Everyone this quarter ({list.length})</h2>
        <ul className="mt-2 flex flex-col gap-1 text-xs">
          {list.map((c) => (
            <li key={c.learnerId}>
              <span className="font-mono">{c.zivaId}</span> {c.name && `· ${c.name}`} · exams {c.examsWritten}/{c.examsSet} · practice weeks {c.weeks}/{c.totalWeeks} ·{" "}
              {c.level ? LEVELS[c.level].label : "not yet"}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
