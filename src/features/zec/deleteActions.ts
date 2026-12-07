"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity } from "@/server/zec/core";

// The administrator deletes a learner or a teacher directly. Both need the
// word DELETE typed, so a slip of the finger cannot remove anyone.
// Shared things are kept: questions, question papers, marking schemes and
// examinations stay in the bank, and payment records keep the ZIVA ID.

const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export type DelState = { error?: string; ok?: string } | undefined;

export async function deleteLearner(_: DelState, f: FormData): Promise<DelState> {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return { error: "Unknown learner." };
  if (text(f, "confirm").toUpperCase() !== "DELETE") return { error: "Type DELETE to confirm." };
  const s = db();
  const { data: who } = await s.from("zec_learners").select("ziva_id, application_no").eq("id", id).maybeSingle();
  if (!who) return { error: "This learner was already removed." };
  // Removes the learner and, through the database links, every learner-specific
  // record: attempts, answers, marks, results, requests, notifications, sessions,
  // referral code and activity.
  const { error } = await s.from("zec_learners").delete().eq("id", id);
  if (error) return { error: `Could not delete: ${error.message}` };
  await s.from("zec_deletions").insert({ learner_id: id });
  if (who.ziva_id) await s.from("zec_login_attempts").delete().like("key", `%:${who.ziva_id}`);
  if (who.application_no) await s.from("zec_login_attempts").delete().like("key", `%:${who.application_no}`);
  await s.from("zec_login_attempts").delete().like("key", `%:${id}`);
  await logActivity(null, "admin", "learner deleted by administrator", { ziva_id: who.ziva_id ?? who.application_no });
  revalidatePath("/admin/zec", "layout");
  return { ok: `${who.ziva_id ?? who.application_no} was deleted.` };
}

export async function deleteTeacher(_: DelState, f: FormData): Promise<DelState> {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return { error: "Unknown teacher." };
  if (text(f, "confirm").toUpperCase() !== "DELETE") return { error: "Type DELETE to confirm." };
  const s = db();
  const { data: who } = await s.from("zec_teachers").select("full_name, email").eq("id", id).maybeSingle();
  if (!who) return { error: "This teacher was already removed." };
  // Sessions, notifications and subject links go with the account. Submissions
  // stay (marked "teacher removed") so their questions and history remain.
  const { error } = await s.from("zec_teachers").delete().eq("id", id);
  if (error) return { error: `Could not delete: ${error.message}` };
  await s.from("zec_login_attempts").delete().eq("key", `teacher:${who.email}`);
  await logActivity(null, "admin", "teacher deleted by administrator", { teacher: who.full_name });
  revalidatePath("/admin/zec", "layout");
  return { ok: `${who.full_name} was deleted.` };
}
