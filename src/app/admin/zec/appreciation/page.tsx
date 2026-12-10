import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ActionForm } from "@/features/zec/ActionForm";
import { addExpense, setAllocation, suggestAppreciation, updateAppreciation, voidExpense } from "@/features/zec/financeActions";
import { EXPENSE_LABEL, contributions, monthMoney, monthTitle, thisMonth } from "@/server/zec/finance";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC finance and teacher appreciation" };
export const dynamic = "force-dynamic";

const ghs = (n: number) => `GH₵${(Math.round(n * 100) / 100).toFixed(2)}`;
const STATUS: Record<string, string> = { proposed: "Proposed", approved: "Approved (not yet paid)", paid: "Paid", cancelled: "Cancelled" };

export default async function Appreciation({ searchParams }: PageProps<"/admin/zec/appreciation">) {
  const admin = await requireAdmin();
  const q = String((await searchParams).m ?? "");
  const m = /^\d{4}-\d{2}$/.test(q) ? q : thisMonth();
  const [y, mo] = m.split("-").map(Number);
  const prev = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
  const s = db();
  const [money, contrib, { data: expenses }, { data: appr }, { data: fm }, { data: log }] = await Promise.all([
    monthMoney(m),
    contributions(m),
    s.from("zec_expenses").select("id, category, amount_ghs, note, status, void_reason, created_at").eq("month", m).order("created_at"),
    s.from("zec_appreciation").select("teacher_id, proposed_ghs, approved_ghs, status, payment_ref, paid_at, note").eq("month", m),
    s.from("zec_finance_months").select("allocation_ghs, notes").eq("month", m).maybeSingle(),
    s.from("zec_finance_audit").select("at, actor, action, detail").order("at", { ascending: false }).limit(25),
  ]);
  const recOf = new Map((appr ?? []).map((a) => [a.teacher_id, a]));
  const rows = contrib.filter((c) => c.points > 0 || c.submitted > 0 || recOf.has(c.teacherId)).sort((a, b) => b.points - a.points);

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">🏅 Finance &amp; teacher appreciation</h1>
      <ZecNav active="appreciation" />
      <nav className="mt-4 flex items-center gap-3 text-sm">
        <a href={`?m=${prev}`} className="underline">
          ← {monthTitle(prev)}
        </a>
        <strong className="text-lg">{monthTitle(m)}</strong>
        <a href={`?m=${next}`} className="underline">
          {monthTitle(next)} →
        </a>
      </nav>
      <p className="mt-3 rounded-lg bg-black/5 p-3 text-sm dark:bg-white/5">
        ZEC intends to provide monthly teacher appreciation payments from June 2027, subject to available programme funds. Appreciation amounts may vary.
        Unless a separate written agreement specifies a fixed amount, no teacher is guaranteed a fixed monthly payment. Nothing here is paid or promised until
        you approve it, and nothing is marked paid until you confirm the payment.
      </p>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Money for {monthTitle(m)}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Learner fees (verified)", `${ghs(money.revenue)} · ${money.payments}`],
            ["Payment charges", ghs(money.paystack)],
            ["Expenses", ghs(money.expenses)],
            ["Available", ghs(money.available)],
            ["Set aside for teachers", money.allocation === null ? "not set" : ghs(money.allocation)],
            ["Approved for teachers", ghs(money.approved)],
            ["Paid to teachers", ghs(money.paid)],
            ["Balance after approvals", ghs(money.balanceAfter)],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl bg-black/5 p-3 dark:bg-white/5">
              <p className="text-xs text-foreground/70">{l}</p>
              <p className="text-lg font-bold">{v}</p>
            </div>
          ))}
        </div>
        {money.waiting > 0 && <p className="mt-2 text-sm text-amber-900">{money.waiting} learner payment(s) started this month are not confirmed, so they are not counted.</p>}
        <ActionForm action={setAllocation} submit="Save" className="mt-4 flex flex-wrap items-end gap-2" buttonClass={primaryButtonClasses}>
          <input type="hidden" name="month" value={m} />
          <label className="text-sm">
            Amount for teacher appreciation (GH₵)
            <input name="allocation" type="number" step="0.01" min={0} defaultValue={fm?.allocation_ghs ?? ""} className={`${fieldClasses} max-w-[10rem]`} />
          </label>
          <label className="text-sm">
            Note
            <input name="notes" defaultValue={fm?.notes ?? ""} maxLength={1000} className={`${fieldClasses} max-w-xs`} />
          </label>
        </ActionForm>
        <p className="mt-1 text-xs text-foreground/60">You decide this amount after hosting, charges, administration, savings and learner support. It is never calculated automatically.</p>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Expenses</h2>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {(expenses ?? []).map((e) => (
            <li key={e.id} className={e.status === "void" ? "text-foreground/50 line-through" : ""}>
              {EXPENSE_LABEL[e.category]} · {ghs(Number(e.amount_ghs))} {e.note && `· ${e.note}`}
              {e.status === "void" ? (
                <span className="no-underline"> (voided: {e.void_reason})</span>
              ) : (
                <details className="inline-block pl-2">
                  <summary className="cursor-pointer text-xs text-red-700">void</summary>
                  <form action={voidExpense} className="flex gap-1">
                    <input type="hidden" name="id" value={e.id} />
                    <input name="reason" required placeholder="Reason" className={`${fieldClasses} mt-0`} />
                    <button className={secondaryButtonClasses}>Void</button>
                  </form>
                </details>
              )}
            </li>
          ))}
          {!(expenses ?? []).length && <li className="text-foreground/60">None recorded.</li>}
        </ul>
        <ActionForm action={addExpense} submit="Add expense" className="mt-3 flex flex-wrap items-end gap-2" buttonClass={secondaryButtonClasses}>
          <input type="hidden" name="month" value={m} />
          <label className="text-sm">
            Kind
            <select name="category" className={fieldClasses}>
              {Object.entries(EXPENSE_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Amount (GH₵)
            <input name="amount" type="number" step="0.01" min={0.01} required className={`${fieldClasses} max-w-[8rem]`} />
          </label>
          <label className="text-sm">
            Note
            <input name="note" maxLength={300} className={fieldClasses} />
          </label>
        </ActionForm>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Teachers&apos; contributions and appreciation</h2>
        <p className="mt-1 text-sm text-foreground/70">
          Points favour quality: each approved paper earns 10 × its review score/100 (7 if not scored), each review done earns 2. Points only suggest a share;
          you decide every amount.
        </p>
        <ActionForm action={suggestAppreciation} submit="Suggest amounts from the allocation" className="mt-2" buttonClass={secondaryButtonClasses}>
          <input type="hidden" name="month" value={m} />
        </ActionForm>
        {!rows.length && <p className="mt-3 text-sm text-foreground/60">No contributions this month yet.</p>}
        <ul className="mt-3 flex flex-col gap-3">
          {rows.map((c) => {
            const r = recOf.get(c.teacherId);
            return (
              <li key={c.teacherId} className="rounded-xl border border-black/10 p-3 text-sm dark:border-white/10">
                <p className="font-semibold">
                  {c.name} {c.teacherNo && <span className="font-mono text-xs">{c.teacherNo}</span>} · {c.points} points
                </p>
                <p className="text-foreground/75">
                  Papers sent {c.submitted} · approved {c.approved}
                  {c.avgScore !== null && ` (average score ${Math.round(c.avgScore)}/100)`} · returned for correction {c.returned} · reviews done {c.reviews} ·
                  learners who wrote their papers {c.learnersWrote}
                </p>
                <p className="mt-1">
                  {r ? (
                    <>
                      <strong>{STATUS[r.status]}</strong>: proposed {ghs(Number(r.proposed_ghs))}
                      {r.approved_ghs !== null && ` · approved ${ghs(Number(r.approved_ghs))}`}
                      {r.status === "paid" && ` · paid ${when(r.paid_at)} (ref ${r.payment_ref})`}
                    </>
                  ) : (
                    "No appreciation record yet."
                  )}
                </p>
                {r?.status !== "paid" && (
                  <div className="mt-2 flex flex-wrap gap-3">
                    {(!r || r.status === "proposed" || r.status === "cancelled") && (
                      <ActionForm action={updateAppreciation} submit="Save proposal" className="flex items-end gap-1" buttonClass={secondaryButtonClasses}>
                        <input type="hidden" name="month" value={m} />
                        <input type="hidden" name="teacher" value={c.teacherId} />
                        <input type="hidden" name="step" value="propose" />
                        <input name="amount" type="number" step="0.01" min={0} defaultValue={r?.proposed_ghs ?? ""} className={`${fieldClasses} mt-0 max-w-[7rem]`} />
                      </ActionForm>
                    )}
                    {r?.status === "proposed" && (
                      <ActionForm action={updateAppreciation} submit="Approve" className="flex items-end gap-1" buttonClass={primaryButtonClasses}>
                        <input type="hidden" name="month" value={m} />
                        <input type="hidden" name="teacher" value={c.teacherId} />
                        <input type="hidden" name="step" value="approve" />
                        <input name="amount" type="number" step="0.01" min={0.01} defaultValue={r.proposed_ghs} className={`${fieldClasses} mt-0 max-w-[7rem]`} />
                      </ActionForm>
                    )}
                    {r?.status === "approved" && (
                      <ActionForm action={updateAppreciation} submit="Mark paid" className="flex items-end gap-1" buttonClass={primaryButtonClasses}>
                        <input type="hidden" name="month" value={m} />
                        <input type="hidden" name="teacher" value={c.teacherId} />
                        <input type="hidden" name="step" value="paid" />
                        <input name="payment_ref" required placeholder="MoMo transaction ID" className={`${fieldClasses} mt-0 max-w-[12rem]`} />
                      </ActionForm>
                    )}
                    {r && r.status !== "cancelled" && (
                      <ActionForm action={updateAppreciation} submit="Cancel" className="flex items-end gap-1" buttonClass="text-xs text-red-700 underline">
                        <input type="hidden" name="month" value={m} />
                        <input type="hidden" name="teacher" value={c.teacherId} />
                        <input type="hidden" name="step" value="cancel" />
                      </ActionForm>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Finance record (last 25 changes)</h2>
        <ul className="mt-2 flex flex-col gap-1 text-xs">
          {(log ?? []).map((l, i) => (
            <li key={i}>
              {when(l.at)} · {l.actor} · {l.action} · {JSON.stringify(l.detail)}
            </li>
          ))}
          {!(log ?? []).length && <li className="text-foreground/60">Nothing yet.</li>}
        </ul>
      </section>
    </AdminShell>
  );
}
