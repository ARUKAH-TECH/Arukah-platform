"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { notifyTeacher } from "@/server/zec/teacher";
import { EXPENSE_LABEL, contributions, monthMoney, monthTitle } from "@/server/zec/finance";

export type FinState = { error?: string; ok?: string } | undefined;

const UUID = /^[0-9a-f-]{36}$/;
const MONTH = /^\d{4}-\d{2}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const money = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? Math.round(n * 100) / 100 : null;
};

async function audit(actor: string, action: string, detail: Record<string, unknown>) {
  await db().from("zec_finance_audit").insert({ actor: actor.slice(0, 120), action, detail });
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const done = (_m: string) => {
  revalidatePath("/admin/zec/appreciation");
  revalidatePath("/zec/teacher/contribution");
};

/** The amount the Director sets aside for teacher appreciation in a month (never automatic). */
export async function setAllocation(_: FinState, f: FormData): Promise<FinState> {
  const admin = await requireAdmin();
  const m = text(f, "month");
  const raw = text(f, "allocation");
  if (!MONTH.test(m)) return { error: "Unknown month." };
  const v = raw === "" ? null : money(raw);
  if (raw !== "" && v === null) return { error: "Enter an amount in Ghana cedis." };
  const mm = await monthMoney(m);
  if (v !== null && v > Math.max(0, mm.available)) return { error: `That is more than the balance available after charges and expenses (GH₵${mm.available.toFixed(2)}).` };
  await db().from("zec_finance_months").upsert({ month: m, allocation_ghs: v, notes: text(f, "notes").slice(0, 1000), updated_at: new Date().toISOString() });
  await audit(admin.email ?? "admin", "allocation set", { month: m, allocation_ghs: v });
  done(m);
  return { ok: v === null ? "Allocation cleared." : `GH₵${v.toFixed(2)} set aside for ${monthTitle(m)}.` };
}

export async function addExpense(_: FinState, f: FormData): Promise<FinState> {
  const admin = await requireAdmin();
  const m = text(f, "month");
  const category = text(f, "category");
  const amount = money(text(f, "amount"));
  if (!MONTH.test(m)) return { error: "Unknown month." };
  if (!(category in EXPENSE_LABEL)) return { error: "Choose the kind of expense." };
  if (!amount) return { error: "Enter the amount." };
  const { error } = await db().from("zec_expenses").insert({ month: m, category, amount_ghs: amount, note: text(f, "note").slice(0, 300) });
  if (error) return { error: error.message };
  await audit(admin.email ?? "admin", "expense added", { month: m, category, amount_ghs: amount });
  done(m);
  return { ok: "Expense recorded." };
}

/** Expenses are never deleted; a mistaken one is voided with a reason. */
export async function voidExpense(f: FormData) {
  const admin = await requireAdmin();
  const id = text(f, "id");
  const reason = text(f, "reason").slice(0, 300);
  if (!UUID.test(id) || reason.length < 3) return;
  await db().from("zec_expenses").update({ status: "void", void_reason: reason }).eq("id", id).eq("status", "active");
  await audit(admin.email ?? "admin", "expense voided", { id, reason });
  done("");
}

/**
 * Suggests appreciation amounts from the month's allocation, shared by quality-weighted contribution points.
 * Only creates or updates PROPOSED rows; nothing is approved or promised.
 */
export async function suggestAppreciation(_: FinState, f: FormData): Promise<FinState> {
  const admin = await requireAdmin();
  const m = text(f, "month");
  if (!MONTH.test(m)) return { error: "Unknown month." };
  const mm = await monthMoney(m);
  if (mm.allocation === null || mm.allocation <= 0) return { error: "Set the amount for teacher appreciation this month first." };
  const rows = (await contributions(m)).filter((c) => c.points > 0);
  const total = rows.reduce((n, c) => n + c.points, 0);
  if (!total) return { error: "No teacher has an approved paper or a review this month yet." };
  const s = db();
  const { data: fixed } = await s.from("zec_appreciation").select("teacher_id").eq("month", m).in("status", ["approved", "paid"]);
  const locked = new Set((fixed ?? []).map((x) => x.teacher_id));
  let n = 0;
  for (const c of rows) {
    if (locked.has(c.teacherId)) continue;
    const share = Math.floor((mm.allocation * c.points * 100) / total) / 100;
    await s.from("zec_appreciation").upsert({ month: m, teacher_id: c.teacherId, proposed_ghs: share, status: "proposed", updated_at: new Date().toISOString() }, { onConflict: "month,teacher_id" });
    n++;
  }
  await audit(admin.email ?? "admin", "appreciation suggested", { month: m, allocation: mm.allocation, teachers: n });
  done(m);
  return { ok: `Suggested amounts for ${n} teacher(s). Check and change them before approving.` };
}

/** Saves a proposed amount, approves it, marks it paid (after the payment is confirmed) or cancels it. */
export async function updateAppreciation(_: FinState, f: FormData): Promise<FinState> {
  const admin = await requireAdmin();
  const m = text(f, "month");
  const teacher = text(f, "teacher");
  const step = text(f, "step");
  const amount = money(text(f, "amount"));
  if (!MONTH.test(m) || !UUID.test(teacher)) return { error: "Unknown record." };
  const s = db();
  const { data: row } = await s.from("zec_appreciation").select("id, status, approved_ghs").eq("month", m).eq("teacher_id", teacher).maybeSingle();
  const now = new Date().toISOString();
  const who = admin.email ?? "admin";

  if (step === "propose") {
    if (amount === null) return { error: "Enter an amount." };
    if (row && row.status !== "proposed" && row.status !== "cancelled") return { error: "Already approved: cancel it first to change the amount." };
    await s.from("zec_appreciation").upsert({ month: m, teacher_id: teacher, proposed_ghs: amount, status: "proposed", updated_at: now }, { onConflict: "month,teacher_id" });
    await audit(who, "appreciation proposed", { month: m, teacher, amount });
    done(m);
    return { ok: "Proposed amount saved." };
  }
  if (!row) return { error: "Save a proposed amount first." };
  if (step === "approve") {
    if (amount === null || amount <= 0) return { error: "Enter the amount to approve." };
    if (row.status !== "proposed") return { error: "Only a proposed amount can be approved." };
    const mm = await monthMoney(m);
    if (mm.allocation !== null && mm.approved + amount > mm.allocation + 0.001)
      return { error: `That would go over this month's appreciation allocation (GH₵${mm.allocation.toFixed(2)}; already approved GH₵${mm.approved.toFixed(2)}).` };
    await s.from("zec_appreciation").update({ approved_ghs: amount, status: "approved", approved_at: now, note: text(f, "note").slice(0, 500), updated_at: now }).eq("id", row.id);
    await audit(who, "appreciation approved", { month: m, teacher, amount });
    await notifyTeacher(
      teacher,
      `Appreciation approved for ${monthTitle(m)}`,
      `The ZEC Director has approved a teacher appreciation of GH₵${amount.toFixed(2)} for your contribution in ${monthTitle(m)}. You will be told when it has been paid. Thank you.`,
      "/zec/teacher/contribution",
    );
    done(m);
    return { ok: "Approved. The teacher has been told." };
  }
  if (step === "paid") {
    const ref = text(f, "payment_ref").slice(0, 80);
    if (row.status !== "approved") return { error: "Only an approved amount can be marked paid." };
    if (ref.length < 3) return { error: "Enter the payment reference (e.g. the MoMo transaction ID) to confirm it was paid." };
    await s.from("zec_appreciation").update({ status: "paid", paid_at: now, payment_ref: ref, updated_at: now }).eq("id", row.id);
    await audit(who, "appreciation paid", { month: m, teacher, amount: row.approved_ghs, ref });
    await notifyTeacher(teacher, `Appreciation paid for ${monthTitle(m)}`, `GH₵${Number(row.approved_ghs).toFixed(2)} has been paid (reference ${ref}). Thank you for supporting ZEC.`, "/zec/teacher/contribution");
    done(m);
    return { ok: "Marked as paid." };
  }
  if (step === "cancel") {
    if (row.status === "paid") return { error: "A paid record cannot be cancelled." };
    await s.from("zec_appreciation").update({ status: "cancelled", updated_at: now, note: text(f, "note").slice(0, 500) }).eq("id", row.id);
    await audit(who, "appreciation cancelled", { month: m, teacher });
    done(m);
    return { ok: "Cancelled." };
  }
  return { error: "Unknown action." };
}
