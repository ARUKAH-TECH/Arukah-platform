import "server-only";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { initializeTransaction, verifyTransaction } from "@/server/paystack";
import { quickPaymentsEnabled } from "@/server/quickPayments";
import { db } from "@/server/portal/core";
import { billsFor } from "@/server/portal/data";

// Students Portal bills paid online (reference ZB-…). The amount is always the
// bill's balance read from the database, never a number from the browser, and a
// payment counts only after the server has asked Paystack itself.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const BILL_REF = /^ZB-[A-Z0-9]{10}$/;
function newReference() {
  return "ZB-" + Array.from(randomBytes(10), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export function portalPaymentsEnabled() {
  return Boolean(quickPaymentsEnabled());
}

export async function startBillPayment(billId: string, studentId: string): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  if (!portalPaymentsEnabled()) return { ok: false, message: "Online payment isn't available right now. Please pay in person or on WhatsApp." };
  if (!/^[0-9a-f-]{36}$/.test(billId)) return { ok: false, message: "Bill not found." };
  const { bills } = await billsFor(studentId);
  const bill = bills.find((b) => b.id === billId);
  if (!bill || bill.status !== "open" || !(bill.balance > 0)) return { ok: false, message: "This bill has nothing left to pay." };
  const reference = newReference();
  const { error } = await db().from("sp_payments").insert({ bill_id: bill.id, student_id: studentId, amount_ghs: bill.balance, method: "paystack", reference, status: "pending" });
  if (error) {
    console.error("[portal-pay] insert failed", error.message);
    return { ok: false, message: "Payment couldn't be started. Please try again." };
  }
  try {
    const url = await initializeTransaction({
      email: (process.env.PAYSTACK_RECEIPT_EMAIL ?? "").trim(),
      amountGhs: bill.balance,
      reference,
      callbackUrl: `${process.env.SITE_URL!.trim().replace(/\/$/, "")}/students/paid`,
      metadata: { custom_fields: [{ display_name: "ZIVA bill", variable_name: "bill", value: bill.title.slice(0, 100) }] },
    });
    return { ok: true, url };
  } catch (error) {
    console.error("[portal-pay] initialize failed", error instanceof Error ? error.message : error);
    return { ok: false, message: "Payment couldn't be started. Please try again." };
  }
}

export type BillPayState = { state: "paid"; amount: number; title: string } | { state: "pending" | "failed" | "unknown" };

/** Asks Paystack about a ZB- payment and records it (return page and webhook both call this). */
export async function confirmBillPayment(reference: string): Promise<BillPayState> {
  if (!BILL_REF.test(reference) || !portalPaymentsEnabled()) return { state: "unknown" };
  const { data: pay } = await db().from("sp_payments").select("id, bill_id, amount_ghs, status").eq("reference", reference).maybeSingle();
  if (!pay) return { state: "unknown" };
  const { data: bill } = await db().from("sp_bills").select("title").eq("id", pay.bill_id).maybeSingle();
  if (pay.status === "paid") return { state: "paid", amount: Number(pay.amount_ghs), title: bill?.title ?? "" };

  let tx;
  try {
    tx = await verifyTransaction(reference);
  } catch (error) {
    console.error("[portal-pay] verify failed", error instanceof Error ? error.message : error);
    return { state: "pending" };
  }
  const now = new Date().toISOString();
  if (tx.status === "failed" || tx.status === "abandoned") {
    await db().from("sp_payments").update({ status: tx.status, updated_at: now }).eq("id", pay.id).eq("status", "pending");
    return { state: "failed" };
  }
  if (tx.status !== "success") return { state: "pending" };
  const expected = Math.round(Number(pay.amount_ghs) * 100);
  if (tx.currency !== "GHS" || tx.reference !== reference || tx.amountPesewas !== expected) {
    console.error("[portal-pay] mismatch", reference);
    return { state: "failed" };
  }
  await db()
    .from("sp_payments")
    .update({
      status: "paid",
      paid_at: tx.paidAt ?? now,
      channel: tx.channel,
      paystack_id: tx.id,
      fees_ghs: tx.feesPesewas == null ? null : tx.feesPesewas / 100,
      updated_at: now,
    })
    .eq("id", pay.id)
    .eq("status", "pending");
  revalidatePath("/students/home");
  revalidatePath("/admin/students");
  return { state: "paid", amount: Number(pay.amount_ghs), title: bill?.title ?? "" };
}
