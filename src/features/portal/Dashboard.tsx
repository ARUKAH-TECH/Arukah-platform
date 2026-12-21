import Link from "next/link";
import type { ReactNode } from "react";
import { cedis, gradeFor, niceDate, type PortalStudent } from "@/server/portal/core";
import { overview } from "@/server/portal/data";
import { portalPaymentsEnabled } from "@/server/portal/payments";
import { PayButton } from "@/features/portal/PayButton";
import { PortalMenu } from "@/features/portal/PortalMenu";

export type PortalView = "reports" | "fees" | "results" | "notices" | "tasks";

// ZIVA logo colours: royal blue, deep navy and gold on white (owner's choice, 21 Dec 2026).
// Each part of the portal is a drop-down, closed at first, so the page stays short.

const SHOW = 5; // items shown before "Show all"

function Drop({ icon, title, badge, badgeTone = "blue", children }: { id?: string; icon: string; title: string; badge?: string; badgeTone?: "blue" | "gold" | "green"; children: ReactNode }) {
  const tone = badgeTone === "gold" ? "bg-[#fdf3d7] text-[#8a6410]" : badgeTone === "green" ? "bg-emerald-100 text-emerald-800" : "bg-[#e3ecf8] text-[#0b4f9c]";
  return (
    <section className="overflow-hidden rounded-2xl border border-[#d6e2f2] bg-white shadow-[0_1px_3px_rgba(6,48,107,0.08)]">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0b4f9c] text-lg text-white" aria-hidden="true">
          {icon}
        </span>
        <h2 className="min-w-0 flex-1 text-base font-semibold text-[#06306b]">{title}</h2>
        {badge && <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{badge}</span>}
      </div>
      <div className="border-t border-[#e3ecf8] bg-[#f8fbff] p-3">{children}</div>
    </section>
  );
}

function More<T>({ items, render }: { items: T[]; render: (t: T) => ReactNode }) {
  return (
    <>
      <ul className="flex flex-col gap-2">{items.slice(0, SHOW).map(render)}</ul>
      {items.length > SHOW && (
        <details className="mt-2">
          <summary className="cursor-pointer list-none py-2 text-center text-sm font-semibold text-[#0b4f9c] [&::-webkit-details-marker]:hidden">Show all ({items.length})</summary>
          <ul className="flex flex-col gap-2">{items.slice(SHOW).map(render)}</ul>
        </details>
      )}
    </>
  );
}

const card = "rounded-xl border border-[#d6e2f2] bg-white p-3";
const empty = (t: string) => <p className="p-2 text-sm text-[#5a6b82]">{t}</p>;

/** Everything about one learner. Students also get online tasks; parents don't see tasks (owner's choice). */
export async function Dashboard({ student, viewer, view: wanted }: { student: PortalStudent; viewer: "student" | "parent"; view?: string }) {
  const o = await overview(student);
  const openTasks = o.tasks.filter((t) => !t.answer);
  const canPay = portalPaymentsEnabled();
  const paidPayments = o.payments.filter((p) => p.status === "paid");
  const options: { value: PortalView; label: string }[] = [
    { value: "reports", label: `📄 Terminal reports${o.reports.length ? ` (${o.reports.length})` : ""}` },
    { value: "fees", label: `💳 Fees and payments${o.balance > 0 ? ` (owes ${cedis(o.balance)})` : ""}` },
    { value: "results", label: `📊 Results${o.scores.length ? ` (${o.scores.length})` : ""}` },
    { value: "notices", label: `🔔 Notices${o.notices.length ? ` (${o.notices.length})` : ""}` },
    ...(viewer === "student" ? [{ value: "tasks" as const, label: `✏️ Online tasks${openTasks.length ? ` (${openTasks.length} new)` : ""}` }] : []),
  ];
  const view: PortalView = options.some((x) => x.value === wanted) ? (wanted as PortalView) : "reports";

  return (
    <div className="flex flex-col gap-4">
      {/* Summary card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#06306b] via-[#0b4f9c] to-[#1565c0] p-5 text-white shadow-lg">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#d4a017] via-[#f3d98a] to-[#d4a017]" aria-hidden="true" />
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#f3d98a]">{student.student_no}</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{student.full_name}</h1>
        <p className="mt-1 text-sm text-white/80">{[student.class_level, student.service === "home" ? "Home service" : "Online", student.school].filter(Boolean).join(" · ")}</p>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-white/10 p-3 ring-1 ring-white/15">
            <span className="block text-[10px] uppercase tracking-wide text-white/70">Average</span>
            <span className="block text-xl font-bold">{o.average == null ? "–" : `${o.average}%`}</span>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 ring-1 ring-white/15">
            <span className="block text-[10px] uppercase tracking-wide text-white/70">To pay</span>
            <span className="block text-lg font-bold text-[#f3d98a]">{cedis(o.balance)}</span>
          </div>
          {viewer === "student" ? (
            <div className="rounded-2xl bg-white/10 p-3 ring-1 ring-white/15">
              <span className="block text-[10px] uppercase tracking-wide text-white/70">New tasks</span>
              <span className="block text-xl font-bold">{openTasks.length}</span>
            </div>
          ) : (
            <div className="rounded-2xl bg-white/10 p-3 ring-1 ring-white/15">
              <span className="block text-[10px] uppercase tracking-wide text-white/70">Reports</span>
              <span className="block text-xl font-bold">{o.reports.length}</span>
            </div>
          )}
        </div>
      </div>

      <PortalMenu value={view} options={options} />

      {view === "notices" && (
      <Drop id="notices" icon="🔔" title="Notices" badge={o.notices.length ? String(o.notices.length) : undefined}>
        {o.notices.length === 0
          ? empty("No notices yet.")
          : More({
              items: o.notices,
              render: (n) => (
                <li key={n.id} className={card}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold text-[#06306b]">{n.title}</p>
                    <span className="shrink-0 text-xs text-[#5a6b82]">{niceDate(n.created_at)}</span>
                  </div>
                  {n.body && <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[#334155]">{n.body}</p>}
                </li>
              ),
            })}
      </Drop>
      )}

      {view === "results" && (
      <Drop id="results" icon="📊" title="Results" badge={o.average == null ? undefined : `${o.average}%`}>
        {o.scores.length === 0
          ? empty("No scores yet. Scores appear here after the teacher marks the work.")
          : More({
              items: o.scores,
              render: (s) => {
                const pct = Math.round((s.score / s.out_of) * 100);
                return (
                  <li key={s.id} className={card}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0f172a]">{s.subject}</p>
                        <p className="truncate text-xs text-[#5a6b82]">{[s.title, niceDate(s.taken_on)].filter(Boolean).join(" · ")}</p>
                      </div>
                      <div className="w-24 shrink-0 text-right">
                        <p className="font-bold text-[#0b4f9c]">
                          {s.score}/{s.out_of} <span className="text-xs font-bold text-[#b8860b]">{gradeFor(pct).grade}</span>
                        </p>
                        <div className="mt-1 h-1.5 rounded-full bg-[#e3ecf8]">
                          <div className="h-full rounded-full bg-gradient-to-r from-[#0b4f9c] to-[#d4a017]" style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                      </div>
                    </div>
                    {s.comment && <p className="mt-1.5 text-xs italic text-[#334155]">“{s.comment}”</p>}
                  </li>
                );
              },
            })}
      </Drop>
      )}

      {view === "reports" && (
      <Drop id="reports" icon="📄" title="Terminal reports" badge={o.reports.length ? String(o.reports.length) : undefined}>
        {o.reports.length === 0
          ? empty("No report yet. The report appears here at the end of the term.")
          : More({
              items: o.reports,
              render: (r) => (
                <li key={r.id}>
                  <Link href={`/students/report/${r.id}`} className={`${card} flex items-center justify-between gap-3`}>
                    <span>
                      <span className="block font-semibold text-[#06306b]">
                        {r.term}, {r.academic_year}
                      </span>
                      <span className="block text-xs text-[#5a6b82]">Issued {niceDate(r.issued_on)}</span>
                    </span>
                    <span className="rounded-full bg-[#0b4f9c] px-3 py-1.5 text-xs font-bold text-white">Open</span>
                  </Link>
                </li>
              ),
            })}
      </Drop>
      )}

      {view === "tasks" && viewer === "student" && (
        <Drop id="tasks" icon="✏️" title="Online tasks" badge={openTasks.length ? `${openTasks.length} new` : undefined} badgeTone="gold">
          {o.tasks.length === 0
            ? empty("No online tasks yet.")
            : More({
                items: o.tasks,
                render: (t) => (
                  <li key={t.id} className={`${card} flex items-center justify-between gap-3`}>
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0f172a]">{t.title}</p>
                      <p className="text-xs text-[#5a6b82]">
                        {[t.subject, `${t.questions.length} question${t.questions.length === 1 ? "" : "s"}`, t.due_on ? `Due ${niceDate(t.due_on)}` : ""].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {t.answer ? (
                      <span className="shrink-0 text-right text-sm">
                        <span className="block font-bold text-[#0b4f9c]">
                          {t.answer.score}/{t.answer.out_of}
                        </span>
                        <span className="block text-[11px] text-[#5a6b82]">{t.answer.status === "marked" ? "Marked" : "Waiting for teacher"}</span>
                      </span>
                    ) : (
                      <Link href={`/students/task/${t.id}`} className="shrink-0 rounded-full bg-[#d4a017] px-4 py-2 text-sm font-bold text-[#06306b]">
                        Start
                      </Link>
                    )}
                  </li>
                ),
              })}
        </Drop>
      )}

      {view === "fees" && (
      <Drop id="bills" icon="💳" title="Fees and payments" badge={o.balance > 0 ? `Owes ${cedis(o.balance)}` : o.bills.length ? "Paid up" : undefined} badgeTone={o.balance > 0 ? "gold" : "green"}>
        <div className="rounded-xl bg-[#06306b] p-4 text-white">
          <p className="text-xs uppercase tracking-wide text-white/70">Balance to pay</p>
          <p className="text-3xl font-bold text-[#f3d98a]">{cedis(o.balance)}</p>
          <p className="mt-1 text-xs text-white/70">{canPay ? "Pay any bill below with Mobile Money or card (Paystack)." : "Please pay the teacher in person or by MoMo."}</p>
        </div>
        <div className="mt-3">
          {o.bills.length === 0
            ? empty("No bills yet.")
            : More({
                items: o.bills,
                render: (b) => (
                  <li key={b.id} className={`${card} flex items-center justify-between gap-3`}>
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0f172a]">{b.title}</p>
                      <p className="text-xs text-[#5a6b82]">
                        {cedis(b.amount_ghs)}
                        {b.paid > 0 && ` · paid ${cedis(b.paid)}`}
                        {b.due_on && b.balance > 0 ? ` · due ${niceDate(b.due_on)}` : ""}
                      </p>
                    </div>
                    {b.status === "cancelled" ? (
                      <span className="text-xs text-[#5a6b82]">Cancelled</span>
                    ) : b.balance <= 0 ? (
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">Paid ✓</span>
                    ) : canPay ? (
                      <PayButton billId={b.id} studentId={student.id} label={`Pay ${cedis(b.balance)}`} />
                    ) : (
                      <span className="rounded-full bg-[#fdf3d7] px-3 py-1 text-xs font-bold text-[#8a6410]">Owing {cedis(b.balance)}</span>
                    )}
                  </li>
                ),
              })}
        </div>
        {paidPayments.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer list-none py-2 text-sm font-semibold text-[#0b4f9c] [&::-webkit-details-marker]:hidden">Payments received ({paidPayments.length}) ▾</summary>
            <ul className="flex flex-col gap-1.5 text-sm">
              {paidPayments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 rounded-lg bg-white px-3 py-2">
                  <span>
                    {cedis(p.amount_ghs)} · {p.method === "paystack" ? "Online" : p.method === "momo" ? "MoMo" : p.method === "cash" ? "Cash" : "Other"}
                  </span>
                  <span className="text-[#5a6b82]">{niceDate(p.paid_at ?? p.created_at)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Drop>
      )}
    </div>
  );
}
