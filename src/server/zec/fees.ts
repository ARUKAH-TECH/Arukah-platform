import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/server/zec/core";
import { initializeTransaction, toPesewas, verifyTransaction } from "@/server/paystack";
import { quickPaymentsEnabled } from "@/server/quickPayments";

// ZEC monthly fee. Learners who joined with a free code (fee_exempt) never pay.
// Everyone else pays one month at a time through Paystack, after approval.
// A month is added only after Paystack itself confirms the exact amount
// (never because the browser came back from Paystack).

export const FEE_REF = /^ZF-[A-Z0-9]{10}$/;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newRef = () => "ZF-" + Array.from(randomBytes(10), (b) => ALPHABET[b % ALPHABET.length]).join("");

export async function monthlyFee(): Promise<number> {
  const { data } = await db().from("zec_settings").select("value").eq("key", "monthly_fee_ghs").maybeSingle();
  const v = Number(data?.value);
  return Number.isFinite(v) && v >= 1 && v <= 1000 ? v : 20;
}

/** No learner pays before this date (owner: 1 May 2027). Kept in Settings so it can change. */
export async function feesStart(): Promise<Date> {
  const { data } = await db().from("zec_settings").select("value").eq("key", "fees_start").maybeSingle();
  const d = new Date(String(data?.value ?? "2027-05-01T00:00:00Z"));
  return Number.isFinite(d.getTime()) ? d : new Date("2027-05-01T00:00:00Z");
}

export type FeeState = { exempt: boolean; paidUntil: string | null; due: boolean; notYet: Date | null };

/**
 * Before the start date nobody pays. From then everyone pays monthly, except
 * learners who joined with a free code (Paradise Hope) before the start date,
 * and learners the administrator marked free.
 */
export async function feeState(learnerId: string): Promise<FeeState> {
  const [{ data }, start] = await Promise.all([db().from("zec_learners").select("fee_exempt, paid_until").eq("id", learnerId).maybeSingle(), feesStart()]);
  const exempt = Boolean(data?.fee_exempt);
  const paidUntil = data?.paid_until ?? null;
  const notYet = Date.now() < start.getTime() ? start : null;
  return { exempt, paidUntil, notYet, due: !notYet && !exempt && !(paidUntil && Date.parse(paidUntil) > Date.now()) };
}

export const feePaymentsOn = () => quickPaymentsEnabled();

/** Creates a pending payment for one month and returns the Paystack page. */
export async function startFee(learnerId: string, zivaId: string): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  if (!feePaymentsOn()) return { ok: false, message: "Online payment is not switched on yet. Please contact ZIVA on WhatsApp." };
  if (Date.now() < (await feesStart()).getTime()) return { ok: false, message: "There is no monthly fee yet." };
  const s = db();
  const amount = await monthlyFee();
  const reference = newRef();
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
    return { state: "paid" };
  }
  if (tx.status === "failed" || tx.status === "abandoned") {
    await s.from("zec_fee_payments").update({ status: tx.status }).eq("reference", reference).eq("status", "pending");
    return { state: "failed" };
  }
  return { state: "pending" };
}
