import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/server/zec/core";
import { initializeTransaction, toPesewas, verifyTransaction } from "@/server/paystack";
import { quickPaymentsEnabled } from "@/server/quickPayments";

// ZEC monthly fee (owner's plan, 10 Dec 2026): GH₵20 per CALENDAR month from 1 June 2027.
// A payment covers the 1st to the last day of one month (no part months). After a paid month
// there are 5 grace days; from the 6th day examinations stop until the next month is paid.
// Free: learners the Director marked free, and the protected BECE group until BECE ends.
// A month is added only after Paystack itself confirms the exact amount (or the Director
// verifies a MoMo payment by hand) — never because the browser came back from Paystack.

export const FEE_REF = /^ZF-[A-Z0-9]{10}$/;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newFeeRef = () => "ZF-" + Array.from(randomBytes(10), (b) => ALPHABET[b % ALPHABET.length]).join("");
export const GRACE_DAYS = 5;
const DAY = 86_400_000;

export async function monthlyFee(): Promise<number> {
  const { data } = await db().from("zec_settings").select("value").eq("key", "monthly_fee_ghs").maybeSingle();
  const v = Number(data?.value);
  return Number.isFinite(v) && v >= 1 && v <= 1000 ? v : 20;
}

async function dateSetting(key: string, fallback: string): Promise<Date> {
  const { data } = await db().from("zec_settings").select("value").eq("key", key).maybeSingle();
  const d = new Date(String(data?.value ?? fallback));
  return Number.isFinite(d.getTime()) ? d : new Date(fallback);
}

/** No learner pays before this date (owner: 1 June 2027). Kept in Settings so it can change. */
export const feesStart = () => dateSetting("fees_start", "2027-06-01T00:00:00Z");
/** First day of BECE for the current candidates (owner, 11 Dec 2026: 145 days to go → Wed 5 May 2027). Kept in Settings. */
export const beceDate = () => dateSetting("bece_date", "2027-05-05T08:00:00Z");

/**
 * Learners are told about fees only from this day (owner, 11 Dec 2026: announce on 1 May 2027).
 * Before it, learner pages show "Free Access" and the subscription policy is hidden. Kept in Settings.
 */
export const feesAnnounceDate = () => dateSetting("fees_announce", "2027-05-01T00:00:00Z");
export const feesAnnounced = async () => Date.now() >= (await feesAnnounceDate()).getTime();
/** The protected BECE group is free until this day (the Director sets it when BECE ends). */
export const beceFreeUntil = () => dateSetting("bece_free_until", "2027-08-01T00:00:00Z");

/** First moment of the calendar month (Ghana time is UTC). */
export const monthStart = (t: number) => {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
};
export const nextMonth = (t: number) => {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
};

export type FeeStatus = "free" | "active" | "renewal_due" | "grace" | "suspended" | "pending" | "due";
export const FEE_LABEL: Record<FeeStatus, string> = {
  free: "Free Access",
  active: "Active",
  renewal_due: "Renewal Due",
  grace: "Grace Period",
  suspended: "Suspended",
  pending: "Payment Pending Verification",
  due: "Payment Due",
};

export type FeeState = {
  status: FeeStatus;
  /** true = examinations cannot be started now. */
  due: boolean;
  exempt: boolean;
  bece: boolean;
  paidUntil: string | null;
  /** End of the paid month (last day), for display. */
  expires: string | null;
  graceEnds: string | null;
  /** The calendar month a payment now would cover. */
  payFor: string;
  notYet: Date | null;
  freeUntil: Date | null;
};

/** Pure rule, kept separate so it can be tested. */
export function feeRule(p: {
  now: number;
  start: number;
  exempt: boolean;
  bece: boolean;
  beceUntil: number;
  paidUntil: number | null;
  pending: boolean;
}): Omit<FeeState, "paidUntil" | "exempt" | "bece" | "notYet" | "freeUntil"> {
  const cur = monthStart(p.now);
  const covered = p.paidUntil ?? 0;
  // Same rule as the database (zec_fee_paid): the current month, or the month after the last paid one.
  const payFor = new Date(covered > cur ? (monthStart(covered) < covered ? nextMonth(covered) : covered) : cur).toISOString();
  const expires = p.paidUntil ? new Date(p.paidUntil - 1).toISOString() : null;
  const base = { expires, graceEnds: null as string | null, payFor };
  if (p.now < p.start || p.exempt || (p.bece && p.now < p.beceUntil)) return { ...base, status: "free", due: false };
  if (covered > p.now) {
    // Paid for this month. The last 5 days of it: renewal due.
    return { ...base, status: covered - p.now <= GRACE_DAYS * DAY ? "renewal_due" : "active", due: false };
  }
  // Not covered now. Grace runs 5 days after the paid month ends (or after fees start, for everyone already on ZEC then).
  const freeEnded = p.bece ? Math.max(p.start, p.beceUntil) : p.start;
  const graceFrom = p.paidUntil ?? (freeEnded > p.now - 40 * DAY ? freeEnded : 0);
  const graceEnd = graceFrom ? graceFrom + GRACE_DAYS * DAY : 0;
  if (graceFrom && p.now < graceEnd) return { ...base, graceEnds: new Date(graceEnd - 1).toISOString(), status: p.pending ? "pending" : "grace", due: false };
  if (p.pending) return { ...base, status: "pending", due: true };
  return { ...base, status: p.paidUntil || p.start ? "suspended" : "due", due: true };
}

export async function feeState(learnerId: string): Promise<FeeState> {
  const s = db();
  const [{ data }, start, beceUntil, { count }] = await Promise.all([
    s.from("zec_learners").select("fee_exempt, bece_free, paid_until, created_at").eq("id", learnerId).maybeSingle(),
    feesStart(),
    beceFreeUntil(),
    s
      .from("zec_fee_payments")
      .select("id", { count: "exact", head: true })
      .eq("learner_id", learnerId)
      .eq("status", "pending")
      .gt("created_at", new Date(Date.now() - 2 * DAY).toISOString()),
  ]);
  const now = Date.now();
  const exempt = Boolean(data?.fee_exempt);
  const bece = Boolean(data?.bece_free);
  const paidUntil = data?.paid_until ?? null;
  // A learner who joins after fees started gets no grace: they pay before their first examination.
  const joinedAfter = data?.created_at ? Date.parse(data.created_at) >= start.getTime() : false;
  const r = feeRule({
    now,
    start: joinedAfter ? 0 : start.getTime(),
    exempt,
    bece,
    beceUntil: beceUntil.getTime(),
    paidUntil: paidUntil ? Date.parse(paidUntil) : null,
    pending: (count ?? 0) > 0,
  });
  return {
    ...r,
    exempt,
    bece,
    paidUntil,
    notYet: now < start.getTime() ? start : null,
    freeUntil: exempt ? null : bece && now < beceUntil.getTime() ? beceUntil : null,
  };
}

export const feePaymentsOn = () => quickPaymentsEnabled();

/** Creates a pending payment for one month and returns the Paystack page. */
export async function startFee(learnerId: string, zivaId: string): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  if (!feePaymentsOn()) return { ok: false, message: "Online payment is not switched on yet. Please contact ZIVA on WhatsApp." };
  if (Date.now() < (await feesStart()).getTime()) return { ok: false, message: "There is no monthly fee yet." };
  const s = db();
  const amount = await monthlyFee();
  const reference = newFeeRef();
  const { error } = await s.from("zec_fee_payments").insert({ reference, learner_id: learnerId, ziva_id: zivaId, amount_ghs: amount });
  if (error) {
    console.error("[zec-fee] insert failed", error.message);
    return { ok: false, message: "Payment couldn't be started. Please try again." };
  }
  try {
    const site = process.env.SITE_URL!.trim().replace(/\/$/, "");
    const url = await initializeTransaction({
      email: (process.env.PAYSTACK_RECEIPT_EMAIL ?? "").trim(),
      amountGhs: amount,
      reference,
      callbackUrl: `${site}/api/zec/fee/done`,
      metadata: { custom_fields: [{ display_name: "For", variable_name: "for", value: `ZEC monthly fee · ${zivaId}` }] },
    });
    return { ok: true, url };
  } catch (e) {
    console.error("[zec-fee] initialize failed", e instanceof Error ? e.message : e);
    return { ok: false, message: "Payment couldn't be started. Please try again." };
  }
}

/** Asks Paystack, then adds the month once. Safe to call many times (webhook and return page). */
export async function confirmFee(reference: string): Promise<{ state: "paid" | "pending" | "failed" | "unknown" }> {
  if (!FEE_REF.test(reference) || !feePaymentsOn()) return { state: "unknown" };
  const s = db();
  const { data: row } = await s.from("zec_fee_payments").select("reference, amount_ghs, status").eq("reference", reference).maybeSingle();
  if (!row) return { state: "unknown" };
  if (row.status === "success") return { state: "paid" };
  let tx;
  try {
    tx = await verifyTransaction(reference);
  } catch (e) {
    console.error("[zec-fee] verify failed", e instanceof Error ? e.message : e);
    return { state: "pending" };
  }
  if (tx.status === "success") {
    if (tx.currency !== "GHS" || tx.amountPesewas !== toPesewas(Number(row.amount_ghs)) || tx.reference !== reference) {
      console.error("[zec-fee] amount/currency mismatch", reference);
      return { state: "failed" };
    }
    const { error } = await s.rpc("zec_fee_paid", {
      p_ref: reference,
      p_paystack_id: tx.id,
      p_channel: tx.channel,
      p_fees: tx.feesPesewas === null ? null : tx.feesPesewas / 100,
    });
    if (error) {
      console.error("[zec-fee] activate failed", error.message);
      return { state: "pending" };
    }
    await paidNotice(reference);
    return { state: "paid" };
  }
  if (tx.status === "failed" || tx.status === "abandoned") {
    await s.from("zec_fee_payments").update({ status: tx.status }).eq("reference", reference).eq("status", "pending");
    return { state: "failed" };
  }
  return { state: "pending" };
}

/** Fee status of every learner (for the Director's overview). */
export async function feeStatusCounts(): Promise<Record<FeeStatus, number>> {
  const s = db();
  const [{ data: rows }, start, beceUntil, { data: pend }] = await Promise.all([
    s.from("zec_learners").select("id, fee_exempt, bece_free, paid_until, created_at").in("status", ["approved", "inactive"]).eq("is_monitor", false),
    feesStart(),
    beceFreeUntil(),
    s.from("zec_fee_payments").select("learner_id").eq("status", "pending").gt("created_at", new Date(Date.now() - 2 * DAY).toISOString()),
  ]);
  const pending = new Set((pend ?? []).map((p) => p.learner_id as string));
  const out: Record<FeeStatus, number> = { free: 0, active: 0, renewal_due: 0, grace: 0, suspended: 0, pending: 0, due: 0 };
  const now = Date.now();
  for (const l of rows ?? []) {
    const joinedAfter = Date.parse(l.created_at) >= start.getTime();
    const r = feeRule({
      now,
      start: joinedAfter ? 0 : start.getTime(),
      exempt: Boolean(l.fee_exempt),
      bece: Boolean(l.bece_free),
      beceUntil: beceUntil.getTime(),
      paidUntil: l.paid_until ? Date.parse(l.paid_until) : null,
      pending: pending.has(l.id),
    });
    out[r.status]++;
  }
  return out;
}

/** Tells the learner (in ZEC) that a payment is confirmed and which month it covers. Sent once per payment. */
export async function paidNotice(reference: string) {
  const s = db();
  const { data: p } = await s.from("zec_fee_payments").select("learner_id, period_start, amount_ghs, note").eq("reference", reference).eq("status", "success").maybeSingle();
  if (!p?.learner_id || !p.period_start || String(p.note).includes("[notified]")) return;
  const month = new Date(p.period_start).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  await s.from("zec_notifications").insert({
    learner_id: p.learner_id,
    title: "Payment confirmed",
    body: `GH₵${Number(p.amount_ghs)} received for ${month}. Your examinations are open for the whole month. Reference ${reference}.`,
    link: "/zec/home?tab=exams#fee",
  });
  await s.from("zec_fee_payments").update({ note: `${p.note ?? ""} [notified]`.trim().slice(0, 300) }).eq("reference", reference);
}
