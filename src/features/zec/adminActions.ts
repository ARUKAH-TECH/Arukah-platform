"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, endAllSessions, logActivity, notify, randomCode } from "@/server/zec/core";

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
      if (!error) {
        await notify(id, "Welcome to ZIVA EXAMINATION CONSULT", "Your application was approved. Your examinations will appear on this dashboard.");
        break;
      }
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
    if (move.to === "approved") await notify(id, "Your account is active again", "You can start examinations again.");
    if (move.to === "inactive") await notify(id, "Your account is inactive", "You cannot start examinations until ZIVA reactivates your account.");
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
  else if (data?.length) {
    await logActivity(id, "admin", "class changed", { to: cls.code });
    await notify(id, "Your class has changed", `You are now in ${cls.code}. Your ZIVA ID stays the same.`);
  }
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

export async function saveSubject(f: FormData) {
  await requireAdmin();
  const code = text(f, "code").toUpperCase();
  const name = text(f, "name");
  if (!/^[A-Z0-9]{2,10}$/.test(code) || name.length < 2 || name.length > 80) return;
  const { error } = await db().from("zec_subjects").upsert({ code, name }, { onConflict: "code" });
  if (error) console.error("[zec] subject", error.message);
  done();
}

export async function setSubjectStatus(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  const status = text(f, "status");
  if (!UUID.test(id) || !["active", "inactive", "archived"].includes(status)) return;
  await db().from("zec_subjects").update({ status }).eq("id", id);
  done();
}

/** Ticks which subjects each class takes. */
export async function saveClassSubjects(f: FormData) {
  await requireAdmin();
  const pairs = f.getAll("pair").map(String).filter((p) => /^[0-9a-f-]{36}:[0-9a-f-]{36}$/.test(p));
  const s = db();
  const { data: current } = await s.from("zec_class_subjects").select("class_id, subject_id");
  const want = new Set(pairs);
  const have = new Set((current ?? []).map((r) => `${r.class_id}:${r.subject_id}`));
  const add = [...want].filter((p) => !have.has(p)).map((p) => ({ class_id: p.slice(0, 36), subject_id: p.slice(37) }));
  if (add.length) await s.from("zec_class_subjects").insert(add);
  for (const p of [...have].filter((x) => !want.has(x))) {
    await s.from("zec_class_subjects").delete().eq("class_id", p.slice(0, 36)).eq("subject_id", p.slice(37));
  }
  done();
}

export async function saveCategory(f: FormData) {
  await requireAdmin();
  const name = text(f, "name");
  if (name.length < 2 || name.length > 60) return;
  const { data: last } = await db().from("zec_categories").select("sort").order("sort", { ascending: false }).limit(1).maybeSingle();
  const { error } = await db().from("zec_categories").insert({ name, sort: (last?.sort ?? 0) + 1 });
  if (error && error.code !== "23505") console.error("[zec] category", error.message);
  done();
}

export async function toggleCategory(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const { data } = await db().from("zec_categories").select("is_active").eq("id", id).single();
  if (data) await db().from("zec_categories").update({ is_active: !data.is_active }).eq("id", id);
  done();
}

/** Grade boundaries: one line per grade, "grade, lowest %, remark", e.g. "1, 80, Highest". */
export async function saveGrades(f: FormData) {
  await requireAdmin();
  const rows = text(f, "grades")
    .split(/\n+/)
    .map((line) => line.split(",").map((x) => x.trim()))
    .filter((p) => p[0])
    .map((p, i) => ({ grade: p[0].slice(0, 10), min_pct: Number(p[1]), remark: (p[2] ?? "").slice(0, 60), sort: i }));
  if (rows.some((r) => !Number.isFinite(r.min_pct) || r.min_pct < 0 || r.min_pct > 100)) return;
  if (new Set(rows.map((r) => r.grade)).size !== rows.length) return;
  const s = db();
  const { data: old } = await s.from("zec_grades").select("id");
  if (old?.length) await s.from("zec_grades").delete().in("id", old.map((o) => o.id));
  if (rows.length) await s.from("zec_grades").insert(rows);
  await logActivity(null, "admin", "grade boundaries changed", { rows });
  done();
}
