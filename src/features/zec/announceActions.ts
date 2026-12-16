"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity } from "@/server/zec/core";
import { notifyTeacher } from "@/server/zec/teacher";

// Announcements (owner, 16 Dec 2026): one message to all learners (dashboard notice) and/or all approved
// teachers (dashboard notice AND email to their Gmail).

export type AnnounceState = { ok?: string; error?: string } | undefined;

export async function sendAnnouncement(_: AnnounceState, f: FormData): Promise<AnnounceState> {
  await requireAdmin();
  const to = String(f.get("to") ?? "");
  const title = String(f.get("title") ?? "").trim().slice(0, 120);
  const body = String(f.get("body") ?? "").replace(/\r/g, "").trim();
  const link = String(f.get("link") ?? "").trim();
  if (!["learners", "teachers", "both"].includes(to)) return { error: "Choose who receives it." };
  if (title.length < 3) return { error: "Give the announcement a title." };
  if (body.length < 5) return { error: "Type the message." };
  if (link && !/^\/[A-Za-z0-9/_\-?=&.%]*$/.test(link)) return { error: "The link must be a ZEC page such as /zec/join (or leave it empty)." };
  if ((to === "learners" || to === "both") && body.length > 600) return { error: `Learner notices hold up to 600 characters; this message has ${body.length}. Shorten it.` };
  if (body.length > 800) return { error: `Teacher notices hold up to 800 characters; this message has ${body.length}. Shorten it.` };

  const s = db();
  let learners = 0;
  let teachers = 0;
  if (to === "learners" || to === "both") {
    const { data } = await s.from("zec_learners").select("id").in("status", ["approved", "inactive"]);
    if (data?.length) {
      const { error } = await s.from("zec_notifications").insert(data.map((l) => ({ learner_id: l.id, title, body, link })));
      if (error) return { error: `Learner notices could not be saved: ${error.message}` };
      learners = data.length;
    }
  }
  if (to === "teachers" || to === "both") {
    const { data } = await s.from("zec_teachers").select("id").eq("status", "approved");
    // Notice on the dashboard + the same message by email (logged, including failures).
    for (const t of data ?? []) {
      await notifyTeacher(t.id, title, body, link);
      teachers++;
    }
  }
  await logActivity(null, "admin", "announcement sent", { to, title, learners, teachers });
  revalidatePath("/admin/zec/announcements");
  return {
    ok: [learners ? `${learners} learner notice(s) sent` : "", teachers ? `${teachers} teacher(s) notified on the dashboard and by email` : ""].filter(Boolean).join("; ") + ".",
  };
}
