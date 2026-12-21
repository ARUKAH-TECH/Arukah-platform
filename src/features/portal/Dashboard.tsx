import Link from "next/link";
import type { ReactNode } from "react";
import { cedis, gradeFor, niceDate, type PortalStudent } from "@/server/portal/core";
import { overview } from "@/server/portal/data";
import { portalPaymentsEnabled } from "@/server/portal/payments";
import { PayButton } from "@/features/portal/PayButton";

function Section({ id, icon, title, children }: { id: string; icon: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="font-classic flex items-center gap-2 border-b border-[#d9c79a] pb-1.5 text-xl font-semibold text-[#0d2a5c]">
        <span aria-hidden="true">{icon}</span> {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

const card = "rounded-2xl border border-[#e6d9b8] bg-white p-4 shadow-[0_1px_2px_rgba(13,42,92,0.06)]";
const empty = (t: string) => <p className={`${card} text-sm text-[#6b5e4c]`}>{t}</p>;

/** Everything about one learner. Students can answer tasks; parents only see them. */
export async function Dashboard({ student, viewer }: { student: PortalStudent; viewer: "student" | "parent" }) {
  const o = await overview(student);
  const openTasks = o.tasks.filter((t) => !t.answer);
  const canPay = portalPaymentsEnabled();

  return (
    <div className="flex flex-col gap-8">
      {/* Summary */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0d2a5c] to-[#1a4590] p-5 text-white shadow-md">
        <p className="text-xs uppercase tracking-[0.2em] text-[#f3d98a]">{student.student_no}</p>
        <h1 className="font-classic mt-1 text-3xl font-semibold">{student.full_name}</h1>
        <p className="mt-1 text-sm text-white/80">
          {[student.class_level, student.service === "home" ? "Home service" : "Online", student.school].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <a href="#results" className="rounded-2xl bg-white/10 p-3">
            <span className="block text-[10px] uppercase tracking-wide text-white/70">Average</span>
            <span className="block text-xl font-bold">{o.average == null ? "–" : `${o.average}%`}</span>
          </a>
          <a href="#bills" className="rounded-2xl bg-white/10 p-3">
            <span className="block text-[10px] uppercase tracking-wide text-white/70">To pay</span>
            <span className="block text-lg font-bold">{cedis(o.balance)}</span>
          </a>
          <a href="#tasks" className="rounded-2xl bg-white/10 p-3">
            <span className="block text-[10px] uppercase tracking-wide text-white/70">New tasks</span>
            <span className="block text-xl font-bold">{openTasks.length}</span>
          </a>
        </div>
      </div>

      <nav aria-label="Sections" className="sticky top-16 z-10 -mx-4 flex gap-2 overflow-x-auto bg-[#faf5e8]/95 px-4 py-2 text-sm font-semibold backdrop-blur">
        {[
          ["#notices", "🔔 Notices"],
          ["#results", "📊 Results"],
          ["#reports", "📄 Reports"],
          ["#tasks", "✏️ Tasks"],
          ["#bills", "💳 Bills"],
        ].map(([href, label]) => (
          <a key={href} href={href} className="shrink-0 rounded-full border border-[#d9c79a] bg-white px-3 py-1.5 text-[#0d2a5c]">
            {label}
          </a>
        ))}
      </nav>

      <Section id="notices" icon="🔔" title="Notices">
        {o.notices.length === 0 ? (
          empty("No notices yet.")
        ) : (
          <ul className="flex flex-col gap-3">
            {o.notices.map((n) => (
              <li key={n.id} className={card}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold text-[#0d2a5c]">{n.title}</p>
                  <span className="shrink-0 text-xs text-[#6b5e4c]">{niceDate(n.created_at)}</span>
                </div>
                {n.body && <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[#3d342a]">{n.body}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="results" icon="📊" title="Results">
        {o.scores.length === 0 ? (
          empty("No scores yet. Scores appear here after your teacher marks your work.")
        ) : (
          <ul className="flex flex-col gap-2">
            {o.scores.map((s) => {
              const pct = Math.round((s.score / s.out_of) * 100);
              return (
                <li key={s.id} className={`${card} py-3`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{s.subject}</p>
                      <p className="truncate text-xs text-[#6b5e4c]">{[s.title, niceDate(s.taken_on)].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div className="w-24 shrink-0 text-right">
                      <p className="font-bold text-[#0d2a5c]">
                        {s.score}/{s.out_of} <span className="text-xs font-semibold text-[#6b1d24]">{gradeFor(pct).grade}</span>
                      </p>
                      <div className="mt-1 h-1.5 rounded-full bg-[#eee5cf]">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#0d2a5c] to-[#b08a2e]" style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                    </div>
                  </div>
                  {s.comment && <p className="mt-1.5 text-xs italic text-[#3d342a]">“{s.comment}”</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section id="reports" icon="📄" title="Terminal reports">
        {o.reports.length === 0 ? (
          empty("No report yet. Your report appears here at the end of the term.")
        ) : (
          <ul className="flex flex-col gap-2">
            {o.reports.map((r) => (
              <li key={r.id}>
                <Link href={`/students/report/${r.id}`} className={`${card} flex items-center justify-between gap-3 border-[#d9c79a]`}>
                  <span>
                    <span className="block font-semibold text-[#0d2a5c]">
                      {r.term}, {r.academic_year}
                    </span>
                    <span className="block text-xs text-[#6b5e4c]">Issued {niceDate(r.issued_on)}</span>
                  </span>
                  <span className="rounded-full border border-[#0d2a5c] px-3 py-1 text-xs font-bold text-[#0d2a5c]">Open report</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="tasks" icon="✏️" title="Online tasks">
        {o.tasks.length === 0 ? (
          empty("No online tasks yet.")
        ) : (
          <ul className="flex flex-col gap-2">
            {o.tasks.map((t) => (
              <li key={t.id} className={`${card} flex items-center justify-between gap-3`}>
                <div className="min-w-0">
                  <p className="font-semibold">{t.title}</p>
                  <p className="text-xs text-[#6b5e4c]">
                    {[t.subject, `${t.questions.length} question${t.questions.length === 1 ? "" : "s"}`, t.due_on ? `Due ${niceDate(t.due_on)}` : ""].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {t.answer ? (
                  <span className="shrink-0 text-right text-sm">
                    <span className="block font-bold text-[#0d2a5c]">
                      {t.answer.score}/{t.answer.out_of}
                    </span>
                    <span className="block text-[11px] text-[#6b5e4c]">{t.answer.status === "marked" ? "Marked" : "Waiting for teacher"}</span>
                  </span>
                ) : viewer === "student" ? (
                  <Link href={`/students/task/${t.id}`} className="shrink-0 rounded-full bg-[#b08a2e] px-4 py-2 text-sm font-bold text-white">
                    Start
                  </Link>
                ) : (
                  <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">Not done yet</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="bills" icon="💳" title="Bills and payments">
        <div className="rounded-2xl bg-[#0d2a5c] p-4 text-white">
          <p className="text-xs uppercase tracking-wide text-white/70">Balance to pay</p>
          <p className="text-3xl font-bold">{cedis(o.balance)}</p>
          {canPay ? (
            <p className="mt-1 text-xs text-white/70">Pay any bill below with Mobile Money or card (Paystack).</p>
          ) : (
            <p className="mt-1 text-xs text-white/70">Please pay your teacher in person or by MoMo; online payment is coming soon.</p>
          )}
        </div>
        {o.bills.length === 0 ? (
          <div className="mt-3">{empty("No bills yet.")}</div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {o.bills.map((b) => (
              <li key={b.id} className={`${card} flex items-center justify-between gap-3`}>
                <div className="min-w-0">
                  <p className="font-semibold">{b.title}</p>
                  <p className="text-xs text-[#6b5e4c]">
                    {cedis(b.amount_ghs)}
                    {b.paid > 0 && ` · paid ${cedis(b.paid)}`}
                    {b.due_on && b.balance > 0 ? ` · due ${niceDate(b.due_on)}` : ""}
                  </p>
                </div>
                {b.status === "cancelled" ? (
                  <span className="text-xs text-[#6b5e4c]">Cancelled</span>
                ) : b.balance <= 0 ? (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">Paid ✓</span>
                ) : canPay ? (
                  <PayButton billId={b.id} studentId={student.id} label={`Pay ${cedis(b.balance)}`} />
                ) : (
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">Owing {cedis(b.balance)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {o.payments.filter((p) => p.status === "paid").length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-bold text-[#0d2a5c]">Payments received</h3>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {o.payments
                .filter((p) => p.status === "paid")
                .map((p) => (
                  <li key={p.id} className="flex justify-between gap-3 rounded-xl bg-white px-3 py-2">
                    <span>
                      {cedis(p.amount_ghs)} · {p.method === "paystack" ? "Online" : p.method === "momo" ? "MoMo" : p.method === "cash" ? "Cash" : "Other"}
                    </span>
                    <span className="text-[#6b5e4c]">{niceDate(p.paid_at ?? p.created_at)}</span>
                  </li>
                ))}
            </ul>
          </>
        )}
      </Section>
    </div>
  );
}
