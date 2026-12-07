"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, notify, requireLearner } from "@/server/zec/core";
import { notifyTeacher, requireTeacher } from "@/server/zec/teacher";

export type CState = { error?: string; ok?: string } | undefined;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/;

async function tooMany(col: "learner_id" | "teacher_id", id: string) {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await db().from("zec_comments").select("id", { count: "exact", head: true }).eq(col, id).gte("created_at", since);
  return (count ?? 0) >= 5;
}

export async function learnerComment(_: CState, f: FormData): Promise<CState> {
  const me = await requireLearner();
  const body = text(f, "body").slice(0, 1500);
  if (body.length < 2) return { error: "Write your comment." };
  if (await tooMany("learner_id", me.id)) return { error: "You can send up to 5 comments a day. Please try again tomorrow." };
  const { error } = await db().from("zec_comments").insert({ learner_id: me.id, body });
  if (error) return { error: "Could not send. Please try again." };
  await db().from("zec_admin_alerts").insert({ message: `New comment from learner ${me.ziva_id}.` });
  revalidatePath("/zec/home");
  return { ok: "Sent. ZIVA will reply here." };
}

export async function teacherComment(_: CState, f: FormData): Promise<CState> {
  const me = await requireTeacher();
  const body = text(f, "body").slice(0, 1500);
  if (body.length < 2) return { error: "Write your comment." };
  if (await tooMany("teacher_id", me.id)) return { error: "You can send up to 5 comments a day. Please try again tomorrow." };
  const { error } = await db().from("zec_comments").insert({ teacher_id: me.id, body });
  if (error) return { error: "Could not send. Please try again." };
  await db().from("zec_admin_alerts").insert({ message: `New comment from teacher ${me.full_name}.` });
  revalidatePath("/zec/teacher/account");
  return { ok: "Sent. The administrator will reply here." };
}

export async function replyComment(_: CState, f: FormData): Promise<CState> {
  await requireAdmin();
  const id = text(f, "id");
  const reply = text(f, "reply").slice(0, 1500);
  if (!UUID.test(id) || reply.length < 1) return { error: "Write a reply." };
  const now = new Date().toISOString();
  const { data } = await db().from("zec_comments").update({ reply, replied_at: now, read_at: now }).eq("id", id).select("learner_id, teacher_id").maybeSingle();
  if (!data) return { error: "Comment not found." };
  if (data.learner_id) await notify(data.learner_id, "ZIVA replied to your comment", reply.slice(0, 300), "/zec/home?tab=account");
  if (data.teacher_id) await notifyTeacher(data.teacher_id, "The administrator replied to your comment", reply.slice(0, 300), "/zec/teacher/account#comments");
  revalidatePath("/admin/zec/comments");
  return { ok: "Reply sent." };
}

export async function markCommentsRead() {
  await requireAdmin();
  await db().from("zec_comments").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/admin/zec/comments");
}
