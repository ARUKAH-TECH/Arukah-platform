"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, endAllSessions, logActivity, randomCode } from "@/server/zec/core";

// Every action checks the admin (password + two-factor + admin list) first.

const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function done() {
  revalidatePath("/admin/zec", "layout");
}

export async function addYear(f: FormData) {
  await requireAdmin();
  const label = text(f, "label").replace(/\s+/g, "");
  const m = label.match(/^(\d{4})\/(\d{4})$/);
  if (!m || Number(m[2]) !== Number(m[1]) + 1) return;
  const { error } = await db().from("zec_academic_years").insert({ label });
  if (error && error.code !== "23505") console.error("[zec] add year", error.message);
  done();
}

async function activate(id: string) {
  const { data: year } = await db().from("zec_academic_years").select("label").eq("id", id).single();
  if (!year) return;
  const code = `ZEC-${year.label.slice(2, 4)}${year.label.slice(7, 9)}-${randomCode(5)}`;
  const { error } = await db().rpc("zec_activate_year", { p_year: id, p_code: code });
  if (error) console.error("[zec] activate year", error.message);
  else await logActivity(null, "admin", "academic year activated", { year: year.label });
}

/** Makes a year active. Its new general code replaces the old one. */
export async function activateYear(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (UUID.test(id)) await activate(id);
  done();
}

/** A fresh general code for the active year (the old one stops working). */
export async function renewGeneralCode() {
  await requireAdmin();
  const { data: year } = await db().from("zec_academic_years").select("id").eq("is_active", true).maybeSingle();
  if (year) await activate(year.id);
  done();
}

export async function decideApplication(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  const decision = text(f, "decision");
  if (!UUID.test(id)) return;
  if (decision === "approve") {
    for (let i = 0; i < 5; i++) {
      const { error } = await db().rpc("zec_approve", { p_learner: id, p_referral: `R-${randomCode(6)}` });
      if (!error) break;
      if (error.code !== "23505") {
        console.error("[zec] approve", error.message);
        break;
      }
    }
  } else if (decision === "reject") {
    const reason = text(f, "reason").slice(0, 300);
    const { error } = await db().from("zec_learners").update({ status: "rejected", reject_reason: reason, decided_at: new Date().toISOString() }).eq("id", id).eq("status", "pending");
    if (error) console.error("[zec] reject", error.message);
    else await logActivity(id, "admin", "rejected", { reason });
  }
  done();
}

const STATUS_MOVES: Record<string, { from: string[]; to: string }> = {
  suspend: { from: ["approved", "inactive"], to: "suspended" },
  reactivate: { from: ["suspended", "inactive"], to: "approved" },
  inactive: { from: ["approved"], to: "inactive" },
};

export async function setLearnerStatus(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  const move = STATUS_MOVES[text(f, "move")];
  if (!UUID.test(id) || !move) return;
  const patch: Record<string, unknown> = { status: move.to };
  if (move.to === "approved") patch.missed_count = 0;
  const { data, error } = await db().from("zec_learners").update(patch).eq("id", id).in("status", move.from).select("id");
  if (error) console.error("[zec] status", error.message);
  else if (data?.length) {
    if (move.to === "suspended") await endAllSessions(id);
    await logActivity(id, "admin", `status: ${move.to}`);
  }
  done();
}

export async function promoteLearner(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  const classId = text(f, "class");
  if (!UUID.test(id) || !UUID.test(classId)) return;
  const { data: cls } = await db().from("zec_classes").select("code").eq("id", classId).single();
  if (!cls) return;
  const { data, error } = await db().from("zec_learners").update({ class_id: classId }).eq("id", id).neq("status", "pending").neq("status", "rejected").select("id");
  if (error) console.error("[zec] promote", error.message);
  else if (data?.length) await logActivity(id, "admin", "class changed", { to: cls.code });
  done();
}

export async function revokeReferral(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const { error } = await db().from("zec_invite_codes").update({ revoked_at: new Date().toISOString() }).eq("owner_learner_id", id).eq("kind", "referral").is("revoked_at", null);
  if (error) console.error("[zec] revoke referral", error.message);
  else await logActivity(id, "admin", "referral code revoked");
  done();
}

export async function newReferral(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const { data: l } = await db().from("zec_learners").select("status").eq("id", id).single();
  if (!l || !["approved", "inactive"].includes(l.status)) return;
  await db().from("zec_invite_codes").update({ revoked_at: new Date().toISOString() }).eq("owner_learner_id", id).eq("kind", "referral").is("revoked_at", null);
  const { error } = await db().from("zec_invite_codes").insert({ code: `R-${randomCode(6)}`, kind: "referral", owner_learner_id: id });
  if (error) console.error("[zec] new referral", error.message);
  else await logActivity(id, "admin", "new referral code");
  done();
}

export async function saveClass(f: FormData) {
  await requireAdmin();
  const code = text(f, "code").toUpperCase();
  const name = text(f, "name");
  if (!/^[A-Z0-9]{1,8}$/.test(code) || !name || name.length > 60) return;
  const sort = Number(code.replace(/\D/g, "")) || 0;
  const { error } = await db().from("zec_classes").upsert({ code, name, sort }, { onConflict: "code" });
  if (error) console.error("[zec] class", error.message);
  done();
}
