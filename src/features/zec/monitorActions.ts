"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { db, logActivity, startSession } from "@/server/zec/core";
import { startTeacherSession } from "@/server/zec/teacher";

// The Director opens the learner or teacher portal as their own monitoring account, without typing a password:
// these actions only run for a signed-in admin who passed two-factor sign-in.

export async function openMonitorLearner() {
  await requireAdmin();
  const { data } = await db().from("zec_learners").select("id").eq("is_monitor", true).eq("status", "approved").limit(1).maybeSingle();
  if (!data) redirect("/admin/zec?problem=no-monitor-learner");
  await startSession(data.id);
  await logActivity(data.id, "admin", "Director opened the learner view");
  redirect("/zec/home");
}

export async function openMonitorTeacher() {
  await requireAdmin();
  const { data } = await db().from("zec_teachers").select("id").eq("is_monitor", true).eq("status", "approved").limit(1).maybeSingle();
  if (!data) redirect("/admin/zec?problem=no-monitor-teacher");
  await startTeacherSession(data.id);
  redirect("/zec/teacher/home");
}
