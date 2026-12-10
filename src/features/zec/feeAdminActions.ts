"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity, randomCode } from "@/server/zec/core";

const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** A free invitation code (e.g. for Paradise Hope School): learners who join with it never pay the monthly fee. */
export async function newFreeCode(f: FormData) {
  await requireAdmin();
  const label = text(f, "label").slice(0, 80);
  if (label.length < 2) return;
  for (let i = 0; i < 5; i++) {
    const { error } = await db().from("zec_invite_codes").insert({ code: `F-${randomCode(6)}`, kind: "free", label });
    if (!error) break;
  }
  await logActivity(null, "admin", "free code created", { label });
  revalidatePath("/admin/zec");
}

export async function revokeFreeCode(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  await db().from("zec_invite_codes").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("kind", "free");
  await logActivity(null, "admin", "free code stopped", { id });
  revalidatePath("/admin/zec");
}

export async function saveFeeAmount(f: FormData) {
  await requireAdmin();
  const v = Number(text(f, "fee"));
  if (!Number.isFinite(v) || v < 1 || v > 1000) return;
  await db().from("zec_settings").upsert({ key: "monthly_fee_ghs", value: Math.round(v * 100) / 100, updated_at: new Date().toISOString() });
  await logActivity(null, "admin", "monthly fee changed", { ghs: v });
  revalidatePath("/admin/zec/fees");
}

/** Makes one learner free (or paying again). */
export async function setFeeExempt(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const on = text(f, "on") === "1";
  await db().from("zec_learners").update({ fee_exempt: on }).eq("id", id);
  await logActivity(id, "admin", on ? "fee exemption given" : "fee exemption removed");
  revalidatePath("/admin/zec/learners");
}

/** Adds one learner to the protected BECE free group, or removes them. */
export async function setBeceFree(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const on = text(f, "on") === "1";
  await db().from("zec_learners").update({ bece_free: on }).eq("id", id);
  await logActivity(id, "admin", on ? "added to BECE free group" : "removed from BECE free group");
  revalidatePath("/admin/zec/learners");
  revalidatePath("/admin/zec/fees");
}

/** The last day of free access for the BECE group (set when BECE ends). */
export async function saveBeceFreeUntil(f: FormData) {
  await requireAdmin();
  const v = text(f, "until");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  // Free through the whole of that day: the stored moment is the start of the next day.
  const next = new Date(Date.parse(`${v}T00:00:00Z`) + 86_400_000).toISOString();
  await db().from("zec_settings").upsert({ key: "bece_free_until", value: next, updated_at: new Date().toISOString() });
  await logActivity(null, "admin", "BECE free end date changed", { last_free_day: v });
  revalidatePath("/admin/zec/fees");
}

/** The day the monthly fee begins (nobody pays before it). */
export async function saveFeesStart(f: FormData) {
  await requireAdmin();
  const v = text(f, "start");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  await db().from("zec_settings").upsert({ key: "fees_start", value: `${v}T00:00:00Z`, updated_at: new Date().toISOString() });
  await logActivity(null, "admin", "fee start date changed", { start: v });
  revalidatePath("/admin/zec/fees");
}
