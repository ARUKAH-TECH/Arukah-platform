"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity } from "@/server/zec/core";
import { aiQueue, aiTurn } from "@/server/zec/aiCheck";

const UUID = /^[0-9a-f-]{36}$/;
export type AiState = { error?: string; ok?: string } | undefined;

/** Saves the feedback the owner pasted from ChatGPT. Only papers whose turn it is today (first come, first served). */
export async function saveAiFeedback(_: AiState, f: FormData): Promise<AiState> {
  await requireAdmin();
  const id = String(f.get("id") ?? "");
  const feedback = String(f.get("feedback") ?? "").trim();
  if (!UUID.test(id)) return { error: "Unknown paper." };
  if (feedback.length < 10) return { error: "Paste ChatGPT's full answer in the box." };
  if (feedback.length > 12000) return { error: "The answer is too long. Paste only ChatGPT's answer." };
  const q = await aiQueue();
  const t = aiTurn(q, id);
  if (!t.place) return { error: "This paper has already been checked, or it is not waiting for review." };
  if (!t.now)
    return {
      error: q.left === 0 ? `Today's ChatGPT checks (${q.perDay}) are used up. This paper is number ${t.place} in the queue: check it tomorrow.` : `Not this paper's turn yet. It is number ${t.place} in the queue; check the older papers first.`,
    };
  await db().from("zec_submissions").update({ ai_feedback: feedback, ai_checked_at: new Date().toISOString() }).eq("id", id);
  await logActivity(null, "admin", "chatgpt check saved", { submission: id });
  revalidatePath(`/admin/zec/submissions/${id}`);
  revalidatePath("/admin/zec/submissions");
  return { ok: "Saved. You can now approve, return or reject this paper." };
}

export async function saveAiPerDay(f: FormData) {
  await requireAdmin();
  const v = Number(f.get("per_day"));
  if (!Number.isInteger(v) || v < 1 || v > 50) return;
  await db().from("zec_settings").upsert({ key: "ai_checks_per_day", value: v, updated_at: new Date().toISOString() });
  await logActivity(null, "admin", "chatgpt checks per day changed", { per_day: v });
  revalidatePath("/admin/zec/submissions");
}
