"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, audit } from "@/server/auth";
import { clearAttempts, db, endSessionsFor, hashSecret, nameKey, newPin, normalisePhone, verifySecret } from "@/server/portal/core";
import { parseQuestions } from "@/features/portal/tasks";

// Admin (owner only) actions for the Students Portal. Every action checks requireAdmin() first.

const ID = /^[0-9a-f-]{36}$/;
const s = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const n = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  if (v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
const date = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s(f, k)) ? s(f, k) : null);
const cat = (f: FormData) => (["basic", "shs", "university"].includes(s(f, "category")) ? s(f, "category") : "basic");
const uniFields = (f: FormData) => ({
  category: cat(f),
  programme: s(f, "programme", 160),
  major: s(f, "major", 160),
  level: s(f, "level", 40),
  institution: s(f, "institution", 160),
  reg_number: s(f, "reg_number", 60),
});
const subjectsFrom = (raw: string) =>
  raw
    .split(/[,\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 20);

function refresh(studentId?: string) {
  revalidatePath("/admin/students");
  if (studentId) revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/students/home");
}

/** A 4-digit code that no other active student with the same name already has. */
async function uniquePinFor(key: string, exceptId?: string) {
  const { data } = await db().from("sp_students").select("id, code_hash").eq("name_key", key);
  const others = (data ?? []).filter((r) => r.id !== exceptId);
  for (let i = 0; i < 25; i++) {
    const pin = newPin();
    let clash = false;
    for (const o of others) if (await verifySecret(pin, o.code_hash)) clash = true;
    if (!clash) return pin;
  }
  throw new Error("Could not make a unique code.");
}

async function nextStudentNo() {
  const yy = String(new Date().getFullYear()).slice(2);
  const prefix = `ZSC/${yy}/`;
  const { data } = await db().from("sp_students").select("student_no").like("student_no", `${prefix}%`);
  const max = (data ?? []).reduce((m, r) => Math.max(m, Number(String(r.student_no).slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export type NewCodes = {
  ok: true;
  studentId: string;
  studentName: string;
  studentNo: string;
  studentPin: string | null;
  parentPhone: string | null;
  parentName: string;
  parentPin: string | null;
  parentExisted: boolean;
};
export type ActionError = { ok: false; message: string };

/** Adds a learner (and their parent). The codes are returned ONCE to show the owner; only hashes are stored. */
export async function createStudent(form: FormData): Promise<NewCodes | ActionError> {
  await requireAdmin();
  const fullName = s(form, "full_name", 120).replace(/\s+/g, " ");
  const key = nameKey(fullName);
  if (key.length < 2) return { ok: false, message: "Type the learner's full name." };
  const rawPhone = s(form, "parent_phone", 30);
  const phone = rawPhone ? normalisePhone(rawPhone) : null;
  if (rawPhone && !phone) return { ok: false, message: "The parent's phone number doesn't look right (10 digits, e.g. 024 000 0000)." };
  try {
    const studentPin = await uniquePinFor(key);
    const studentNo = await nextStudentNo();
    const { data: st, error } = await db()
      .from("sp_students")
      .insert({
        student_no: studentNo,
        full_name: fullName,
        name_key: key,
        class_level: s(form, "class_level", 40),
        school: s(form, "school", 120),
        subjects: subjectsFrom(s(form, "subjects", 600)),
        service: s(form, "service") === "online" ? "online" : "home",
        ...uniFields(form),
        code_hash: await hashSecret(studentPin),
      })
      .select("id")
      .single();
    if (error || !st) throw new Error(error?.message ?? "insert failed");

    let parentPin: string | null = null;
    let parentExisted = false;
    const parentName = s(form, "parent_name", 120);
    if (phone) {
      const { data: existing } = await db().from("sp_parents").select("id").eq("phone", phone).maybeSingle();
      let parentId = existing?.id as string | undefined;
      if (parentId) {
        parentExisted = true;
      } else {
        parentPin = newPin();
        const { data: p, error: pe } = await db().from("sp_parents").insert({ full_name: parentName, phone, code_hash: await hashSecret(parentPin) }).select("id").single();
        if (pe || !p) throw new Error(pe?.message ?? "parent insert failed");
        parentId = p.id;
      }
      await db().from("sp_parent_students").insert({ parent_id: parentId, student_id: st.id, relationship: s(form, "relationship", 40) });
    }
    await audit("portal.student_added", { student_no: studentNo });
    refresh();
    return { ok: true, studentId: st.id, studentName: fullName, studentNo, studentPin, parentPhone: phone, parentName, parentPin, parentExisted };
  } catch (e) {
    console.error("[portal-admin] create student", e instanceof Error ? e.message : e);
    return { ok: false, message: "The learner couldn't be saved. Please try again." };
  }
}

export async function updateStudent(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  if (!ID.test(id)) return;
  const fullName = s(form, "full_name", 120).replace(/\s+/g, " ");
  if (nameKey(fullName).length < 2) return;
  await db()
    .from("sp_students")
    .update({
      full_name: fullName,
      name_key: nameKey(fullName),
      class_level: s(form, "class_level", 40),
      school: s(form, "school", 120),
      subjects: subjectsFrom(s(form, "subjects", 600)),
      service: s(form, "service") === "online" ? "online" : "home",
      ...uniFields(form),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  refresh(id);
}

export async function setStudentStatus(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  const status = s(form, "status") === "stopped" ? "stopped" : "active";
  if (!ID.test(id)) return;
  await db().from("sp_students").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  if (status === "stopped") await endSessionsFor(id);
  await audit("portal.student_status", { id, status });
  refresh(id);
}

/** Deletes a learner and everything about them (type DELETE to confirm). */
export async function deleteStudent(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  if (!ID.test(id) || s(form, "confirm") !== "DELETE") return;
  await endSessionsFor(id);
  await db().from("sp_students").delete().eq("id", id);
  await audit("portal.student_deleted", { id });
  refresh();
  redirect("/admin/students");
}

/** New code for a student or parent. Signs them out everywhere and clears their lock. Returns the code once. */
export async function resetCode(kind: "student" | "parent", id: string): Promise<{ ok: true; pin: string } | ActionError> {
  await requireAdmin();
  if (!ID.test(id)) return { ok: false, message: "Not found." };
  try {
    if (kind === "student") {
      const { data } = await db().from("sp_students").select("name_key").eq("id", id).maybeSingle();
      if (!data) return { ok: false, message: "Not found." };
      const pin = await uniquePinFor(data.name_key, id);
      await db().from("sp_students").update({ code_hash: await hashSecret(pin), updated_at: new Date().toISOString() }).eq("id", id);
      await endSessionsFor(id);
      await clearAttempts(`student:${data.name_key}`);
      await audit("portal.code_reset", { kind, id });
      return { ok: true, pin };
    }
    const { data } = await db().from("sp_parents").select("phone").eq("id", id).maybeSingle();
    if (!data) return { ok: false, message: "Not found." };
    const pin = newPin();
    await db().from("sp_parents").update({ code_hash: await hashSecret(pin) }).eq("id", id);
    await endSessionsFor(id);
    await clearAttempts(`parent:${data.phone}`);
    await audit("portal.code_reset", { kind, id });
    return { ok: true, pin };
  } catch (e) {
    console.error("[portal-admin] reset code", e instanceof Error ? e.message : e);
    return { ok: false, message: "The code couldn't be changed. Please try again." };
  }
}

/** Links a parent (new or existing phone) to a learner. A new parent's code is returned once. */
export async function addParent(form: FormData): Promise<{ ok: true; pin: string | null; phone: string } | ActionError> {
  await requireAdmin();
  const studentId = s(form, "student_id", 40);
  const phone = normalisePhone(s(form, "phone", 30));
  if (!ID.test(studentId) || !phone) return { ok: false, message: "Type a 10-digit phone number, e.g. 024 000 0000." };
  const { data: existing } = await db().from("sp_parents").select("id").eq("phone", phone).maybeSingle();
  let parentId = existing?.id as string | undefined;
  let pin: string | null = null;
  if (!parentId) {
    pin = newPin();
    const { data, error } = await db().from("sp_parents").insert({ full_name: s(form, "parent_name", 120), phone, code_hash: await hashSecret(pin) }).select("id").single();
    if (error || !data) return { ok: false, message: "The parent couldn't be saved." };
    parentId = data.id;
  }
  await db().from("sp_parent_students").upsert({ parent_id: parentId, student_id: studentId, relationship: s(form, "relationship", 40) });
  refresh(studentId);
  return { ok: true, pin, phone };
}

export async function unlinkParent(form: FormData) {
  await requireAdmin();
  const studentId = s(form, "student_id", 40);
  const parentId = s(form, "parent_id", 40);
  if (!ID.test(studentId) || !ID.test(parentId)) return;
  await db().from("sp_parent_students").delete().eq("student_id", studentId).eq("parent_id", parentId);
  refresh(studentId);
}

// ---------- scores

export async function addScore(form: FormData) {
  await requireAdmin();
  const studentId = s(form, "student_id", 40);
  const score = n(form, "score");
  const outOf = n(form, "out_of");
  const subject = s(form, "subject", 80);
  if (!ID.test(studentId) || score == null || outOf == null || !(outOf > 0) || score < 0 || score > outOf || !subject) return;
  await db().from("sp_scores").insert({ student_id: studentId, subject, title: s(form, "title", 120), score, out_of: outOf, taken_on: date(form, "taken_on") ?? undefined, comment: s(form, "comment", 300) });
  refresh(studentId);
}

export async function deleteScore(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  const studentId = s(form, "student_id", 40);
  if (!ID.test(id)) return;
  await db().from("sp_scores").delete().eq("id", id);
  refresh(studentId);
}

// ---------- terminal reports

export async function saveReport(form: FormData) {
  await requireAdmin();
  const studentId = s(form, "student_id", 40);
  const reportId = s(form, "report_id", 40);
  if (!ID.test(studentId)) return;
  const count = Math.min(20, Number(s(form, "rows")) || 0);
  const subjects = [];
  for (let i = 0; i < count; i++) {
    const subject = s(form, `subject_${i}`, 80);
    if (!subject) continue;
    const cs = n(form, `class_${i}`);
    const ts = n(form, `test_${i}`);
    subjects.push({
      subject,
      class_score: cs == null ? null : Math.max(0, Math.min(50, cs)),
      test_score: ts == null ? null : Math.max(0, Math.min(50, ts)),
      remark: s(form, `remark_${i}`, 80),
    });
  }
  const row = {
    student_id: studentId,
    term: s(form, "term", 40) || "First Term",
    academic_year: s(form, "academic_year", 20) || "2026/2027",
    subjects,
    lessons_attended: n(form, "lessons_attended"),
    lessons_total: n(form, "lessons_total"),
    conduct: s(form, "conduct", 60),
    attitude: s(form, "attitude", 60),
    interest: s(form, "interest", 80),
    teacher_remark: s(form, "teacher_remark", 600),
    next_term_begins: date(form, "next_term_begins"),
    issued_on: date(form, "issued_on") ?? new Date().toISOString().slice(0, 10),
    released: form.get("released") === "on",
    updated_at: new Date().toISOString(),
  };
  let id = reportId;
  if (ID.test(reportId)) {
    await db().from("sp_reports").update(row).eq("id", reportId).eq("student_id", studentId);
  } else {
    const { data } = await db().from("sp_reports").insert(row).select("id").single();
    id = data?.id ?? "";
  }
  refresh(studentId);
  redirect(`/admin/students/${studentId}/report?rid=${id}&saved=1`);
}

export async function deleteReport(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  const studentId = s(form, "student_id", 40);
  if (!ID.test(id)) return;
  await db().from("sp_reports").delete().eq("id", id);
  refresh(studentId);
  redirect(`/admin/students/${studentId}`);
}

// ---------- notices

export async function addNotice(form: FormData) {
  await requireAdmin();
  const title = s(form, "title", 120);
  if (!title) return;
  const target = ["all", "class", "student"].includes(s(form, "target")) ? s(form, "target") : "all";
  const studentId = s(form, "student_id", 40);
  if (target === "student" && !ID.test(studentId)) return;
  await db()
    .from("sp_notices")
    .insert({ title, body: s(form, "body", 2000), target, class_level: target === "class" ? s(form, "class_level", 40) : "", student_id: target === "student" ? studentId : null });
  revalidatePath("/admin/students/notices");
  refresh(target === "student" ? studentId : undefined);
}

export async function deleteNotice(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  if (!ID.test(id)) return;
  await db().from("sp_notices").delete().eq("id", id);
  revalidatePath("/admin/students/notices");
  refresh();
}

// ---------- bills and payments

export async function addBill(form: FormData) {
  await requireAdmin();
  const studentId = s(form, "student_id", 40);
  const amount = n(form, "amount");
  const title = s(form, "title", 120);
  if (!ID.test(studentId) || amount == null || !(amount > 0) || !title) return;
  await db().from("sp_bills").insert({ student_id: studentId, title, amount_ghs: Math.round(amount * 100) / 100, due_on: date(form, "due_on") });
  await audit("portal.bill_added", { studentId, amount });
  refresh(studentId);
}

export async function cancelBill(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  const studentId = s(form, "student_id", 40);
  if (!ID.test(id)) return;
  await db().from("sp_bills").update({ status: "cancelled" }).eq("id", id);
  await audit("portal.bill_cancelled", { id });
  refresh(studentId);
}

/** Cash or direct MoMo received in person. */
export async function recordPayment(form: FormData) {
  await requireAdmin();
  const billId = s(form, "bill_id", 40);
  const studentId = s(form, "student_id", 40);
  const amount = n(form, "amount");
  const method = ["cash", "momo", "other"].includes(s(form, "method")) ? s(form, "method") : "cash";
  if (!ID.test(billId) || !ID.test(studentId) || amount == null || !(amount > 0)) return;
  const now = new Date().toISOString();
  await db().from("sp_payments").insert({ bill_id: billId, student_id: studentId, amount_ghs: Math.round(amount * 100) / 100, method, status: "paid", paid_at: now, note: s(form, "note", 200) });
  await audit("portal.payment_recorded", { billId, amount, method });
  refresh(studentId);
}

// ---------- online tasks

export async function createTask(form: FormData): Promise<{ ok: true; id: string } | ActionError> {
  await requireAdmin();
  const title = s(form, "title", 120);
  if (!title) return { ok: false, message: "Give the task a title." };
  const { questions, problems } = parseQuestions(String(form.get("questions") ?? "").slice(0, 20000));
  if (problems.length) return { ok: false, message: problems.slice(0, 4).join(" ") };
  const target = ["all", "class", "student"].includes(s(form, "target")) ? s(form, "target") : "all";
  const studentId = s(form, "student_id", 40);
  if (target === "student" && !ID.test(studentId)) return { ok: false, message: "Choose the learner." };
  const { data, error } = await db()
    .from("sp_tasks")
    .insert({
      title,
      subject: s(form, "subject", 80),
      instructions: s(form, "instructions", 1000),
      questions,
      target,
      class_level: target === "class" ? s(form, "class_level", 40) : "",
      student_id: target === "student" ? studentId : null,
      due_on: date(form, "due_on"),
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, message: "The task couldn't be saved." };
  revalidatePath("/admin/students/tasks");
  refresh();
  return { ok: true, id: data.id };
}

export async function setTaskPublished(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  if (!ID.test(id)) return;
  await db().from("sp_tasks").update({ published: s(form, "published") === "true" }).eq("id", id);
  revalidatePath("/admin/students/tasks");
  revalidatePath(`/admin/students/tasks/${id}`);
  refresh();
}

/** The teacher marks the written answers of one hand-in. */
export async function markAnswer(form: FormData) {
  await requireAdmin();
  const answerId = s(form, "answer_id", 40);
  const taskId = s(form, "task_id", 40);
  if (!ID.test(answerId) || !ID.test(taskId)) return;
  const [{ data: ans }, { data: task }] = await Promise.all([
    db().from("sp_task_answers").select("answers").eq("id", answerId).maybeSingle(),
    db().from("sp_tasks").select("questions").eq("id", taskId).maybeSingle(),
  ]);
  if (!ans || !task) return;
  const qs = (task.questions ?? []) as { kind: string; marks: number }[];
  const answers = ((ans.answers ?? []) as { given: string; correct: boolean | null; awarded: number }[]).map((a, i) => {
    if (qs[i]?.kind !== "written") return a;
    const max = qs[i].marks > 0 ? qs[i].marks : 1;
    const v = n(form, `mark_${i}`);
    return { ...a, awarded: v == null ? 0 : Math.max(0, Math.min(max, v)) };
  });
  const score = answers.reduce((t, a) => t + Number(a.awarded || 0), 0);
  await db()
    .from("sp_task_answers")
    .update({ answers, score, status: "marked", marked_at: new Date().toISOString(), teacher_comment: s(form, "comment", 500) })
    .eq("id", answerId);
  revalidatePath(`/admin/students/tasks/${taskId}`);
  refresh();
}

// ---------- subjects / courses list and registration

/** Replaces the learner's registered subjects/courses for one academic year with the ticked ones. */
export async function saveRegistrations(form: FormData) {
  await requireAdmin();
  const studentId = s(form, "student_id", 40);
  const year = s(form, "academic_year", 20);
  if (!ID.test(studentId) || !/^\d{4}\/\d{4}$/.test(year)) return;
  const ids = form.getAll("course_id").map(String).filter((x) => ID.test(x)).slice(0, 40);
  await db().from("sp_registrations").delete().eq("student_id", studentId).eq("academic_year", year);
  if (ids.length) await db().from("sp_registrations").insert(ids.map((course_id) => ({ student_id: studentId, course_id, academic_year: year })));
  await audit("portal.registrations_saved", { studentId, year, count: ids.length });
  refresh(studentId);
}

export async function addCourse(form: FormData) {
  await requireAdmin();
  const title = s(form, "title", 160);
  if (!title) return;
  await db()
    .from("sp_courses")
    .upsert({ category: cat(form), code: s(form, "code", 20).toUpperCase(), title, sort: Number(s(form, "sort")) || 100, active: true }, { onConflict: "category,code,title" });
  revalidatePath("/admin/students/subjects");
}

export async function setCourseActive(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  if (!ID.test(id)) return;
  await db().from("sp_courses").update({ active: s(form, "active") === "true" }).eq("id", id);
  revalidatePath("/admin/students/subjects");
}

// ---------- lesson days

export async function addMeeting(form: FormData) {
  await requireAdmin();
  const studentId = s(form, "student_id", 40);
  const day = Number(s(form, "day"));
  const starts = s(form, "starts", 8);
  const ends = s(form, "ends", 8);
  if (!ID.test(studentId) || !(day >= 1 && day <= 7) || !/^\d{2}:\d{2}$/.test(starts)) return;
  await db()
    .from("sp_meetings")
    .insert({ student_id: studentId, day, starts, ends: /^\d{2}:\d{2}$/.test(ends) ? ends : null, subject: s(form, "subject", 160), note: s(form, "note", 160) });
  refresh(studentId);
}

export async function deleteMeeting(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  const studentId = s(form, "student_id", 40);
  if (!ID.test(id)) return;
  await db().from("sp_meetings").delete().eq("id", id);
  refresh(studentId);
}

// ---------- materials needed

export async function addMaterial(form: FormData) {
  await requireAdmin();
  const studentId = s(form, "student_id", 40);
  const item = s(form, "item", 160);
  if (!ID.test(studentId) || !item) return;
  await db().from("sp_materials").insert({ student_id: studentId, item, quantity: s(form, "quantity", 40), note: s(form, "note", 160) });
  refresh(studentId);
}

export async function setMaterialStatus(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 40);
  const studentId = s(form, "student_id", 40);
  if (!ID.test(id)) return;
  if (s(form, "status") === "delete") await db().from("sp_materials").delete().eq("id", id);
  else await db().from("sp_materials").update({ status: s(form, "status") === "provided" ? "provided" : "needed" }).eq("id", id);
  refresh(studentId);
}
