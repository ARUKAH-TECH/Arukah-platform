import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { beceFreeUntil, feePaymentsOn, feesStart, monthlyFee } from "@/server/zec/fees";
import { AdminShell } from "@/features/admin/AdminShell";
import { recordManualPayment, reversePayment, saveBeceFreeUntil, saveFeeAmount, saveFeesStart } from "@/features/zec/feeAdminActions";
import { ActionForm } from "@/features/zec/ActionForm";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC fees" };
export const dynamic = "force-dynamic";

const money = (n: number) => `GH₵${(Math.round(n * 100) / 100).toFixed(2)}`;
const monthKey = (iso: string) => iso.slice(0, 7);
const monthName = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

type Pay = {
  reference: string;
  ziva_id: string;
  amount_ghs: number;
  fees_ghs: number | null;
  status: string;
  channel: string;
  paid_at: string | null;
  period_start: string | null;
  period_end: string | null;
  created_at: string;
  method: string;
  momo_ref: string;
  reversed_reason: string;
};

export default async function ZecFees() {
  const admin = await requireAdmin();
  const s = db();
  const [start, beceUntil] = await Promise.all([feesStart(), beceFreeUntil()]);
  const lastBeceDay = new Date(beceUntil.getTime() - 86_400_000);
  const [fee, { data: pays }, { data: exams }, { count: exempt }, { count: paying }, { count: bece }] = await Promise.all([
    monthlyFee(),
    s
      .from("zec_fee_payments")
      .select("reference, ziva_id, amount_ghs, fees_ghs, status, channel, paid_at, period_start, period_end, created_at, method, momo_ref, reversed_reason")
      .order("created_at", { ascending: false })
      .limit(2000),
    s
      .from("zec_exams")
      .select("id, title, opens_at, status, submission_id, zec_attempts(status)")
      .not("submission_id", "is", null)
      .in("status", ["published", "closed"]),
    s.from("zec_learners").select("id", { count: "exact", head: true }).eq("fee_exempt", true).in("status", ["approved", "inactive"]).eq("is_monitor", false),
    s.from("zec_learners").select("id", { count: "exact", head: true }).gt("paid_until", new Date().toISOString()).eq("is_monitor", false),
    s.from("zec_learners").select("id", { count: "exact", head: true }).eq("bece_free", true).in("status", ["approved", "inactive"]).eq("is_monitor", false),
  ]);
  const ok = ((pays ?? []) as Pay[]).filter((p) => p.status === "success" && p.paid_at);
  const gross = ok.reduce((n, p) => n + Number(p.amount_ghs), 0);
  const fees = ok.reduce((n, p) => n + Number(p.fees_ghs ?? 0), 0);
  const months = new Map<string, { n: number; gross: number; fees: number }>();
  for (const p of ok) {
    const k = monthKey(p.paid_at!);
    const m = months.get(k) ?? { n: 0, gross: 0, fees: 0 };
    m.n += 1;
    m.gross += Number(p.amount_ghs);
    m.fees += Number(p.fees_ghs ?? 0);
    months.set(k, m);
  }

  // Teachers who helped: their examinations that learners wrote, by month.
  const subIds = [...new Set((exams ?? []).map((e) => e.submission_id as string))];
  const { data: subs } = subIds.length ? await s.from("zec_submissions").select("id, zec_teachers(full_name, school)").in("id", subIds) : { data: [] };
  const who = new Map((subs ?? []).map((x) => [x.id, x.zec_teachers as unknown as { full_name: string; school: string } | null]));
  const help = new Map<string, Map<string, { name: string; exams: number; wrote: number }>>();
  for (const e of exams ?? []) {
    const t = who.get(e.submission_id as string);
    const name = t ? `${t.full_name} (${t.school})` : "(teacher removed)";
    const k = monthKey(e.opens_at);
    const m = help.get(k) ?? new Map();
    const row = m.get(name) ?? { name, exams: 0, wrote: 0 };
    row.exams += 1;
    row.wrote += ((e.zec_attempts as { status: string }[]) ?? []).filter((a) => a.status === "submitted").length;
    m.set(name, row);
    help.set(k, m);
  }
  const allMonths = [...new Set([...months.keys(), ...help.keys()])].sort().reverse();
  const waiting = ((pays ?? []) as Pay[]).filter((p) => p.status === "pending").length;
  // Possible duplicates: the same learner paid twice for the same month, or started several payments in one day.
  const byMonth = new Map<string, Pay[]>();
  for (const p of ok) {
    const k = `${p.ziva_id}|${(p.period_start ?? "").slice(0, 7)}`;
    byMonth.set(k, [...(byMonth.get(k) ?? []), p]);
  }
  const doublePaid = [...byMonth.values()].filter((v) => v.length > 1);
  const pendByDay = new Map<string, number>();
  for (const p of (pays ?? []) as Pay[]) if (p.status === "pending") pendByDay.set(`${p.ziva_id}|${p.created_at.slice(0, 10)}`, (pendByDay.get(`${p.ziva_id}|${p.created_at.slice(0, 10)}`) ?? 0) + 1);
  const manyStarts = [...pendByDay.entries()].filter(([, n]) => n >= 3);
  const reversed = ((pays ?? []) as Pay[]).filter((p) => p.status === "reversed");

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">💰 ZEC fees and money raised</h1>
      <ZecNav active="fees" />

      <section className={`${box} mt-6`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Total raised", money(gross)],
            ["Paystack charges", money(fees)],
            ["You receive", money(gross - fees)],
            ["Payments", String(ok.length)],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl bg-black/5 p-3 dark:bg-white/5">
              <p className="text-xs text-foreground/70">{l}</p>
              <p className="text-xl font-bold">{v}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-foreground/75">
          Learners paid up now: <strong>{paying ?? 0}</strong> · BECE free group: <strong>{bece ?? 0}</strong> · Marked free: <strong>{exempt ?? 0}</strong>
          {waiting > 0 && ` · ${waiting} payment(s) started but not finished`}
        </p>
        {!feePaymentsOn() && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-950">Online payment is switched off (Paystack settings are missing in Vercel).</p>}
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Record a MoMo payment you checked yourself</h2>
        <p className="mt-1 text-sm text-foreground/70">
          For money sent straight to the ZEC MoMo number. Check the SMS first. One month per entry; the month is worked out automatically. Each MoMo
          transaction ID can be used only once.
        </p>
        <ActionForm action={recordManualPayment} submit="Record and apply" className="mt-3 grid gap-2 sm:grid-cols-2" buttonClass={`${primaryButtonClasses} sm:col-span-2 justify-self-start`}>
          <label className="text-sm">
            Learner&apos;s ZEC ID
            <input name="ziva_id" required placeholder="ZEC/26/0001" className={fieldClasses} />
          </label>
          <label className="text-sm">
            MoMo transaction ID (from the SMS)
            <input name="momo_ref" required className={fieldClasses} />
          </label>
          <label className="text-sm">
            Amount received (GH₵)
            <input name="amount" type="number" step="0.01" required defaultValue={fee} className={fieldClasses} />
          </label>
          <label className="text-sm">
            Note (optional)
            <input name="note" maxLength={200} className={fieldClasses} />
          </label>
        </ActionForm>
      </section>

      {(doublePaid.length > 0 || manyStarts.length > 0) && (
        <section className="mt-6 rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 text-sm text-amber-950">
          <h2 className="font-semibold">⚠️ Possible duplicate payments</h2>
          <ul className="mt-2 list-disc pl-5">
            {doublePaid.map((v) => (
              <li key={v[0].reference}>
                {v[0].ziva_id} paid {v.length} times for {monthName((v[0].period_start ?? "").slice(0, 7))}: {v.map((p) => p.reference).join(", ")}. Paid ahead, or
                a mistake? Reverse one below if it was a mistake.
              </li>
            ))}
            {manyStarts.map(([k, n]) => (
              <li key={k}>
                {k.split("|")[0]} started {n} payments on {k.split("|")[1]} that were not finished.
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">By month, with the teachers who helped</h2>
        <p className="mt-1 text-sm text-foreground/70">
          For each month: money received, and the teachers whose approved examinations learners wrote that month. You decide how much to give each teacher.
        </p>
        {!allMonths.length && <p className="mt-2 text-sm text-foreground/70">Nothing yet.</p>}
        <ul className="mt-3 flex flex-col gap-4">
          {allMonths.map((k) => {
            const m = months.get(k) ?? { n: 0, gross: 0, fees: 0 };
            const t = [...(help.get(k)?.values() ?? [])].sort((a, b) => b.wrote - a.wrote);
            return (
              <li key={k} className="rounded-xl border border-black/10 p-3 dark:border-white/10">
                <p className="font-semibold">{monthName(k)}</p>
                <p className="text-sm">
                  {m.n} payments · raised {money(m.gross)} · Paystack {money(m.fees)} · <strong>you receive {money(m.gross - m.fees)}</strong>
                </p>
                {t.length > 0 ? (
                  <table className="mt-2 w-full text-sm">
                    <thead>
                      <tr className="text-left">
                        <th className="pr-2">Teacher</th>
                        <th className="pr-2">Exams</th>
                        <th>Learners who wrote</th>
                      </tr>
                    </thead>
                    <tbody>
                      {t.map((r) => (
                        <tr key={r.name} className="border-t border-black/10 dark:border-white/10">
                          <td className="py-1 pr-2">{r.name}</td>
                          <td className="pr-2">{r.exams}</td>
                          <td>{r.wrote}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="mt-1 text-xs text-foreground/60">No teacher examinations this month.</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">When fees start</h2>
        <p className="mt-1 text-sm text-foreground/75">
          {Date.now() < start.getTime() ? "Fees are paused: nobody pays until " : "Fees started on "}
          <strong>{start.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</strong>. From then every learner pays
          GH₵{fee} per calendar month (1st to last day), Paradise included. After a paid month there are 5 grace days; from the 6th day
          examinations stop until the next month is paid. Learners who join after this day pay before their first examination.
        </p>
        <form action={saveFeesStart} className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-sm">
            Fees start on
            <input name="start" type="date" defaultValue={start.toISOString().slice(0, 10)} className={`${fieldClasses} max-w-[12rem]`} />
          </label>
          <button className={primaryButtonClasses}>Save</button>
        </form>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">BECE free group</h2>
        <p className="mt-1 text-sm text-foreground/75">
          Learners already on ZEC who are writing BECE 2027 (B9 learners who joined before fees start) stay free until the day you set here. Add or remove
          learners on the Learners page. <strong>{bece ?? 0}</strong> learners are in the group.
        </p>
        <form action={saveBeceFreeUntil} className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-sm">
            Last free day
            <input name="until" type="date" defaultValue={lastBeceDay.toISOString().slice(0, 10)} className={`${fieldClasses} max-w-[12rem]`} />
          </label>
          <button className={primaryButtonClasses}>Save</button>
        </form>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Monthly fee</h2>
        <form action={saveFeeAmount} className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-sm">
            Amount per month (GH₵)
            <input name="fee" type="number" min={1} max={1000} step="0.5" defaultValue={fee} className={`${fieldClasses} max-w-[8rem]`} />
          </label>
          <button className={primaryButtonClasses}>Save</button>
        </form>
        <p className="mt-2 text-xs text-foreground/60">A payment covers one calendar month: the current month, or the next month if this one is already paid. There are no part months.</p>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Recent payments</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="pr-2">Paid</th>
                <th className="pr-2">ZEC ID</th>
                <th className="pr-2">Amount</th>
                <th className="pr-2">How</th>
                <th className="pr-2">Month</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {ok.slice(0, 100).map((p) => (
                <tr key={p.reference} className="border-t border-black/10 align-top dark:border-white/10">
                  <td className="py-1 pr-2">{when(p.paid_at)}</td>
                  <td className="pr-2 font-mono">{p.ziva_id}</td>
                  <td className="pr-2">{money(Number(p.amount_ghs))}</td>
                  <td className="pr-2">
                    {p.method === "manual" ? `MoMo, checked by you (${p.momo_ref})` : p.channel === "mobile_money" ? "MoMo (Paystack)" : p.channel}
                  </td>
                  <td className="pr-2">{p.period_start ? monthName(p.period_start.slice(0, 7)) : "—"}</td>
                  <td>
                    <span className="font-mono text-xs">{p.reference}</span>
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-red-700">Reverse</summary>
                      <ActionForm action={reversePayment} submit="Reverse this payment" className="mt-1 flex flex-col gap-1" buttonClass={`${secondaryButtonClasses} self-start`}>
                        <input type="hidden" name="reference" value={p.reference} />
                        <input name="reason" required placeholder="Reason (kept in the record)" className={fieldClasses} />
                      </ActionForm>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {reversed.length > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer">Reversed payments ({reversed.length})</summary>
            <ul className="mt-2 flex flex-col gap-1">
              {reversed.map((p) => (
                <li key={p.reference}>
                  {p.reference} · {p.ziva_id} · {money(Number(p.amount_ghs))} — {p.reversed_reason}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </AdminShell>
  );
}
