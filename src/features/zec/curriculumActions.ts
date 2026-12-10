"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity } from "@/server/zec/core";

export type CState = { error?: string; ok?: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/**
 * Adds topics for a subject, one per line: "Strand > Sub-strand > Topic" (sub-strand and topic optional).
 * Existing lines are skipped, so the list can be pasted again safely.
 */
export async function addTopics(_: CState, f: FormData): Promise<CState> {
  await requireAdmin();
  const subject = text(f, "subject");
  if (!UUID.test(subject)) return { error: "Choose the subject." };
  const lines = text(f, "lines")
    .split(/\r?\n/)
    .map((l) => l.split(">").map((x) => x.trim().replace(/\s+/g, " ")))
    .filter((p) => p[0]);
  if (!lines.length) return { error: 'Type at least one line, e.g. "Number > Fractions > Adding fractions".' };
  if (lines.length > 300) return { error: "At most 300 lines at a time." };
  const s = db();
  const { data: last } = await s.from("zec_curriculum").select("sort").eq("subject_id", subject).order("sort", { ascending: false }).limit(1).maybeSingle();
  let sort = (last?.sort ?? 0) + 1;
  const rows = lines.map(([strand, sub = "", topic = ""]) => ({ subject_id: subject, strand: strand.slice(0, 200), sub_strand: sub.slice(0, 200), topic: topic.slice(0, 200), sort: sort++ }));
  const { data, error } = await s.from("zec_curriculum").upsert(rows, { onConflict: "subject_id,strand,sub_strand,topic", ignoreDuplicates: true }).select("id");
  if (error) return { error: error.message };
  await logActivity(null, "admin", "curriculum topics added", { subject, count: data?.length ?? 0 });
  revalidatePath("/admin/zec/curriculum");
  return { ok: `${data?.length ?? 0} new line(s) added.` };
}

export async function setTopicActive(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  await db().from("zec_curriculum").update({ is_active: text(f, "on") === "1" }).eq("id", id);
  revalidatePath("/admin/zec/curriculum");
}

/** Checks the whole bank for questions that look alike, and lists new pairs for a person to decide. */
export async function scanRepeats(_: CState): Promise<CState> {
  await requireAdmin();
  const { data, error } = await db().rpc("zec_flag_all_similar", { p_min: 0.55 });
  if (error) return { error: error.message };
  await logActivity(null, "admin", "question bank scanned for repeats", { new_pairs: data });
  revalidatePath("/admin/zec/curriculum");
  return { ok: `${data ?? 0} new possible repeat(s) found.` };
}
