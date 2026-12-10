"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity } from "@/server/zec/core";

export type MState = { error?: string; ok?: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;
const PATH = /^images\/[0-9a-z.-]+\.(png|jpg|webp)$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Records a picture uploaded to the library (the browser uploaded it with a one-time ticket). */
export async function registerMedia(input: { path: string; title: string; subjectId: string; source: string; owner: string; permission: string; ai: boolean }): Promise<{ id?: string; error?: string }> {
  await requireAdmin();
  if (!PATH.test(input.path)) return { error: "Unknown picture." };
  const dir = input.path.slice(0, input.path.lastIndexOf("/"));
  const { data: found } = await db().storage.from("zec-files").list(dir, { search: input.path.slice(dir.length + 1), limit: 1 });
  if (!found?.length) return { error: "The upload was not found. Try again." };
  if (input.source.trim().length < 2) return { error: "Say where the picture comes from (e.g. drawn by ZEC, teacher's own, textbook with permission)." };
  const { data, error } = await db()
    .from("zec_media")
    .insert({
      storage_path: input.path,
      title: input.title.trim().slice(0, 160),
      subject_id: UUID.test(input.subjectId) ? input.subjectId : null,
      source: input.source.trim().slice(0, 200),
      owner: input.owner.trim().slice(0, 200),
      permission: input.permission.trim().slice(0, 300),
      ai_generated: input.ai,
    })
    .select("id")
    .single();
  if (error || !data) return { error: error?.message ?? "Could not save." };
  await logActivity(null, "admin", "picture added to the media library", { media: data.id });
  revalidatePath("/admin/zec/media");
  return { id: data.id };
}

/** Approve or reject a picture, or correct its details. AI-made pictures need a note saying they were checked. */
export async function reviewMedia(_: MState, f: FormData): Promise<MState> {
  await requireAdmin();
  const id = text(f, "id");
  const status = text(f, "status");
  if (!UUID.test(id) || !["pending", "approved", "rejected"].includes(status)) return { error: "Unknown picture." };
  const s = db();
  const { data: m } = await s.from("zec_media").select("ai_generated").eq("id", id).maybeSingle();
  if (!m) return { error: "Unknown picture." };
  const note = text(f, "checked_note").slice(0, 500);
  const ai = f.get("ai") === "on";
  if (status === "approved" && ai && note.length < 5) return { error: "This picture was made by AI: write what you checked (labels, measurements, correctness) before approving." };
  await s
    .from("zec_media")
    .update({
      title: text(f, "title").slice(0, 160),
      source: text(f, "source").slice(0, 200),
      owner: text(f, "owner").slice(0, 200),
      permission: text(f, "permission").slice(0, 300),
      ai_generated: ai,
      status,
      checked_note: note,
      approved_at: status === "approved" ? new Date().toISOString() : null,
    })
    .eq("id", id);
  await logActivity(null, "admin", `picture ${status}`, { media: id });
  revalidatePath("/admin/zec/media");
  return { ok: status === "approved" ? "Approved: learners can now see it where it is attached." : status === "rejected" ? "Rejected: learners will not see it." : "Saved." };
}

/** Attaches a library picture to a question, as a question picture or as an answer option (A = 0). */
export async function attachMedia(input: { questionId: string; mediaId: string; caption: string; optionIndex: number | null }): Promise<{ error?: string; ok?: string }> {
  await requireAdmin();
  if (!UUID.test(input.questionId) || !UUID.test(input.mediaId)) return { error: "Choose a picture." };
  const opt = input.optionIndex === null || !Number.isInteger(input.optionIndex) || input.optionIndex < 0 || input.optionIndex > 9 ? null : input.optionIndex;
  const s = db();
  const { data: last } = await s.from("zec_question_media").select("sort").eq("question_id", input.questionId).order("sort", { ascending: false }).limit(1).maybeSingle();
  const { error } = await s
    .from("zec_question_media")
    .upsert({ question_id: input.questionId, media_id: input.mediaId, caption: input.caption.trim().slice(0, 200), option_index: opt, sort: (last?.sort ?? 0) + 1 }, { onConflict: "question_id,media_id" });
  if (error) return { error: error.message };
  revalidatePath("/admin/zec/bank");
  return { ok: "Picture attached." };
}

export async function detachMedia(questionId: string, mediaId: string): Promise<void> {
  await requireAdmin();
  if (!UUID.test(questionId) || !UUID.test(mediaId)) return;
  await db().from("zec_question_media").delete().eq("question_id", questionId).eq("media_id", mediaId);
  revalidatePath("/admin/zec/bank");
}

/** A short-lived link to view any library picture (admin only). */
export async function mediaLink(path: string): Promise<string | null> {
  await requireAdmin();
  if (!PATH.test(path)) return null;
  return (await db().storage.from("zec-files").createSignedUrl(path, 600)).data?.signedUrl ?? null;
}
