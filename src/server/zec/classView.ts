import "server-only";
import { db } from "@/server/zec/core";

// Which examinations a learner may write, and whether the class is shown (owner, 12 Dec 2026):
//  - JHS 1 (B7): only JHS 1 examinations, and the class is shown.
//  - JHS 2 (B8): JHS 1 and JHS 2 examinations; no class is shown anywhere on their exams.
//  - Candidates (B9): JHS 1, JHS 2 and candidate examinations; no class is shown.
// Generally: a learner may write examinations of their own class and every lower class.

export async function classAccess(learnerClassId: string): Promise<{ allowed: string[]; showClass: boolean }> {
  const { data } = await db().from("zec_classes").select("id, code, sort");
  const all = (data ?? []) as { id: string; code: string; sort: number }[];
  const mine = all.find((c) => c.id === learnerClassId);
  if (!mine) return { allowed: [learnerClassId], showClass: true };
  return { allowed: all.filter((c) => c.sort <= mine.sort).map((c) => c.id), showClass: mine.sort <= 7 };
}

/** Removes class names (JHS 1, B8, Basic 9, Form 2 …) from a title or note, for learners who must not see the class. */
export function noClass(text: string): string {
  return text
    .replace(/\b(?:J\.?\s?H\.?\s?S\.?|JHS|Basic|Form|Primary|Class)\s*[-.]?\s*(?:[1-9]|one|two|three)\b/gi, "")
    .replace(/\bB\s?[789]\b/g, "")
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/\s*([–—\-·|,:])\s*(?=[–—\-·|,:]|$)/g, "")
    .replace(/^\s*[–—\-·|,:]\s*/, "")
    .replace(/\s{2,}/g, " ")
    .trim() || text;
}
