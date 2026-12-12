"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { autoTooMany, db, hashSecret, randomCode, recordAttempt, recordAutoMiss, tooManyAttempts, verifySecret } from "@/server/zec/core";
import {
  allowedSubjects,
  endAllTeacherSessions,
  endTeacherSession,
  mailTeacher,
  normaliseEmail,
  notifyTeacher,
  requireTeacher,
  startTeacherSession,
  submissionEvent,
  teacherPasswordProblem,
} from "@/server/zec/teacher";
import { findSlot, showTime } from "@/server/zec/schedule";
import { heardFromValue } from "@/features/zec/heardFrom";
import { ROLE_LABEL, TEACHER_POLICY_KEY, TEACHER_POLICY_TITLE, TEACHER_POLICY_VERSION, sameName } from "@/features/zec/teacherPolicy";

export type TState = { error?: string; ok?: string } | undefined;

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/;
const LOCKED = "Too many attempts. Please wait 15 minutes and try again.";
const PAPER = /^papers\/[0-9a-z.-]+\.(pdf|docx|doc)$/;
// Ghana keeps UTC all year, so a typed date and time is read as UTC.
const ghanaTime = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00Z`) : null);

async function alertAdmin(message: string) {
  await db().from("zec_admin_alerts").insert({ message: message.slice(0, 500) });
}

/** Tells the active reviewers of the subject (not the author) that a paper is waiting. */
async function notifyReviewers(subjectId: string, authorId: string, submissionId: string, title: string, again: boolean) {
  const s = db();
  const { data: subj } = await s.from("zec_subjects").select("maths_science").eq("id", subjectId).maybeSingle();
  // Mathematics/Science reviewers cover both subjects, as for submitting.
  const subjectIds = subj?.maths_science
    ? ((await s.from("zec_subjects").select("id").eq("maths_science", true).eq("status", "active")).data ?? []).map((x) => x.id)
    : [subjectId];
  const { data: links } = await s.from("zec_teacher_subjects").select("teacher_id").in("subject_id", subjectIds);
  const ids = [...new Set((links ?? []).map((l) => l.teacher_id as string))].filter((x) => x !== authorId);
  if (!ids.length) return;
  const { data: reviewers } = await s.from("zec_teachers").select("id, roles").in("id", ids).eq("status", "approved").eq("is_monitor", false);
  for (const r of reviewers ?? []) {
    const roles = (r.roles as string[] | null) ?? [];
    if (!roles.includes("subject_reviewer") && !roles.includes("senior_reviewer")) continue;
    await notifyTeacher(r.id, `${again ? "Corrected paper" : "New paper"} to review: ${title}`, "A paper in your subject is waiting for your evaluation.", `/zec/teacher/reviews/${submissionId}`);
  }
}

// ---------- applying and signing in

export async function applyAsTeacher(_: TState, f: FormData): Promise<TState> {
  const name = text(f, "name").replace(/\s+/g, " ");
  const school = text(f, "school").replace(/\s+/g, " ");
  const email = normaliseEmail(text(f, "email"));
  const picked = [...new Set(f.getAll("subject").map(String).filter((x) => UUID.test(x)))].slice(0, 20);
  const classIds = [...new Set(f.getAll("class").map(String).filter((x) => UUID.test(x)))].slice(0, 10);
  const qualification = text(f, "qualification").replace(/\s+/g, " ");
  const experienceText = text(f, "experience");
  const experience = Number(experienceText);
  const role = text(f, "role");
  const signature = text(f, "signature").replace(/\s+/g, " ");
  const password = String(f.get("password") ?? "");
  if (name.length < 3 || name.length > 100) return { error: "Enter your full name." };
  if (school.length < 3 || school.length > 120) return { error: "Enter the name of the school where you teach (or last taught)." };
  if (!email) return { error: "Enter your Gmail address, for example kofi.mensah@gmail.com." };
  if (qualification.length < 2 || qualification.length > 200) return { error: "Enter your professional qualification, for example Diploma in Basic Education." };
  if (!/^\d{1,2}$/.test(experienceText) || experience > 60) return { error: "Enter your years of teaching experience as a number (0 if you are just starting)." };
  if (!picked.length) return { error: "Choose the subject you want to contribute." };
  if (!classIds.length) return { error: "Tick the classes you can prepare examinations for." };
  if (!(role in ROLE_LABEL)) return { error: "Choose your preferred role." };
  const bad = teacherPasswordProblem(password);
  if (bad) return { error: bad };
  if (password !== String(f.get("confirm") ?? "")) return { error: "The two passwords are not the same." };
  if (f.get("policy") !== "yes") return { error: "Read the teachers' policy and tick the box to agree to it." };
  if (!sameName(signature, name)) return { error: "Type your full name exactly as above to sign the policy." };
  if (f.get("consent") !== "yes") return { error: "Tick the box to agree to how your details are used." };
  if (await tooManyAttempts("teacher-apply", 10, 60)) return { error: LOCKED };

  const s = db();
  const [{ data: subj }, { data: cls }] = await Promise.all([
    s.from("zec_subjects").select("id, name, maths_science").eq("status", "active").in("id", picked),
    s.from("zec_classes").select("id, name, sort").eq("is_active", true).in("id", classIds).order("sort"),
  ]);
  if (!subj?.length) return { error: "Choose the subject you want to contribute." };
  if (!cls?.length) return { error: "Tick the classes you can prepare examinations for." };
  // One subject only; Mathematics and Science teachers may tick both.
  if (subj.length > 1 && !subj.every((x) => x.maths_science)) return { error: "Choose one subject only. Only Mathematics and Science teachers can choose both." };
  const wanted = subj.map((x) => x.name).join(", ").slice(0, 300);
  const classes = cls.map((x) => x.name).join(", ").slice(0, 100);
  const { data: existing } = await s.from("zec_teachers").select("id").eq("email", email).maybeSingle();
  if (existing) return { error: "An application with this email address already exists. Sign in, or ask the administrator on WhatsApp." };
  const password_hash = await hashSecret(password);
  for (let i = 0; i < 5; i++) {
    const application_no = `ZT-${randomCode(6)}`;
    const { data: row, error } = await s
      .from("zec_teachers")
      .insert({
        application_no,
        full_name: name,
        school,
        email,
        password_hash,
        wanted_subjects: wanted,
        consent: true,
        heard_from: heardFromValue(f.get("heard_from")),
        qualification,
        experience_years: experience,
        classes,
        preferred_role: role,
      })
      .select("id")
      .single();
    if (!error && row) {
      // The ticked subjects become the teacher's subjects when the administrator approves.
      await s.from("zec_teacher_subjects").insert(subj.map((x) => ({ teacher_id: row.id, subject_id: x.id })));
      await s.from("zec_policy_acceptances").insert({
        policy_key: TEACHER_POLICY_KEY,
        policy_version: TEACHER_POLICY_VERSION,
        user_kind: "teacher",
        user_id: row.id,
        reference: application_no,
        signature,
      });
      await recordAttempt("teacher-apply", true);
      await alertAdmin(`New teacher application: ${name} (${school}), ${wanted}.`);
      await mailTeacher(
        row.id,
        `ZEC: application received (${application_no})`,
        `Thank you for applying to contribute to ZIVA EXAMINATION CONSULT (ZEC).\n\n` +
          `Application number: ${application_no}\nSubject: ${wanted}\nClasses: ${classes}\nPreferred role: ${ROLE_LABEL[role]}\n` +
          `Policy accepted: ${TEACHER_POLICY_TITLE}, version ${TEACHER_POLICY_VERSION}, signed "${signature}".\n\n` +
          `The ZEC Director will review your application. Accepting the policy does not mean you are appointed. ` +
          `We will email you when a decision is made, or if we need more information. Participation is free: ZEC never charges teachers.`,
        "application_received",
      );
      return { ok: application_no };
    }
    if (error.code !== "23505") {
      console.error("[zec] teacher apply", error.message);
      return { error: "Something went wrong. Please try again." };
    }
  }
  return { error: "Something went wrong. Please try again." };
}

/** The applicant answers the Director's request for more information (signs in with email + password). */
export async function answerInfoRequest(_: TState, f: FormData): Promise<TState> {
  const email = normaliseEmail(text(f, "email"));
  const password = String(f.get("password") ?? "");
  const answer = text(f, "answer").slice(0, 2000);
  if (!email) return { error: "Enter the Gmail address you applied with." };
  const key = `teacher:${email}`;
  if (await tooManyAttempts(key)) return { error: LOCKED };
  const { data } = await db().from("zec_teachers").select("id, status, password_hash, full_name, application_no").eq("email", email).maybeSingle();
  if (!data || !(await verifySecret(password, data.password_hash))) {
    await recordAttempt(key, false);
    return { error: "Email address or password is not correct." };
  }
  await recordAttempt(key, true);
  if (data.status !== "info_requested") return { error: "There is no request for more information on this application." };
  if (answer.length < 3) return { error: "Write your answer." };
  await db()
    .from("zec_teachers")
    .update({ status: "pending", info_response: answer, info_answered_at: new Date().toISOString() })
    .eq("id", data.id)
    .eq("status", "info_requested");
  await alertAdmin(`Teacher applicant answered your request: ${data.full_name} (${data.application_no}).`);
  return { ok: "Thank you. Your answer was sent to the Director, and your application is back in the review queue." };
}

export async function teacherLogin(_: TState, f: FormData): Promise<TState> {
  let email = normaliseEmail(text(f, "email"));
  // The Director's monitoring account signs in with its name (e.g. "Zivarukah") instead of an email address.
  if (!email && /^[a-z]{3,30}$/i.test(text(f, "email"))) {
    const { data: mon } = await db().from("zec_teachers").select("email").eq("is_monitor", true).ilike("full_name", text(f, "email")).maybeSingle();
    if (mon?.email) email = mon.email;
  }
  const password = String(f.get("password") ?? "");
  const auto = f.get("auto") === "1";
  if (!email) return { error: auto ? "" : "Enter your Gmail address." };
  const key = `teacher:${email}`;
  if (auto && (await autoTooMany(key))) return { error: "" };
  if (await tooManyAttempts(key)) return { error: auto ? "" : LOCKED };
  const { data } = await db().from("zec_teachers").select("id, status, password_hash").eq("email", email).maybeSingle();
  if (auto && (!data || !(await verifySecret(password, data?.password_hash)))) {
    await recordAutoMiss(key);
    return { error: "" };
  }
  if (!data || !(await verifySecret(password, data?.password_hash))) {
    await recordAttempt(key, false);
    return { error: "Email address or password is not correct." };
  }
  await recordAttempt(key, true);
  if (data.status === "pending") return { error: "Your application is still waiting for the administrator's approval." };
  if (data.status === "info_requested") redirect("/zec/teacher/apply/more?asked=1");
  if (data.status === "rejected") return { error: "Your application was not approved. Contact the administrator on WhatsApp if you have questions." };
  await startTeacherSession(data.id);
  redirect("/zec/teacher/home");
}

export async function teacherLogout() {
  await endTeacherSession();
  redirect("/zec/teacher");
}

export async function teacherChangePassword(_: TState, f: FormData): Promise<TState> {
  const me = await requireTeacher();
  const current = String(f.get("current") ?? "");
  const next = String(f.get("password") ?? "");
  const { data } = await db().from("zec_teachers").select("password_hash").eq("id", me.id).single();
  if (!(await verifySecret(current, data?.password_hash))) return { error: "Your current password is not correct." };
  const bad = teacherPasswordProblem(next);
  if (bad) return { error: bad };
  if (next !== String(f.get("confirm") ?? "")) return { error: "The two new passwords are not the same." };
  await db().from("zec_teachers").update({ password_hash: await hashSecret(next) }).eq("id", me.id);
  await endAllTeacherSessions(me.id);
  await startTeacherSession(me.id);
  return { ok: "Password changed." };
}

export async function teacherMarkRead() {
  const me = await requireTeacher();
  await db().from("zec_teacher_notifications").update({ read_at: new Date().toISOString() }).eq("teacher_id", me.id).is("read_at", null);
  revalidatePath("/zec/teacher", "layout");
}

// ---------- documents

/** A one-time upload permission for a teacher's PDF or Word file. Only active teachers. */
export async function teacherUploadTicket(fileName: string): Promise<{ path: string; token: string } | { error: string }> {
  const me = await requireTeacher();
  if (me.status !== "approved") return { error: "Your account is not active, so you cannot upload." };
  const ext = (fileName.split(".").pop() ?? "").toLowerCase();
  if (!["pdf", "docx", "doc"].includes(ext)) return { error: "Choose a PDF or Word file (.pdf, .docx or .doc)." };
  const path = `papers/${new Date().toISOString().slice(0, 10)}-${randomBytes(8).toString("hex")}.${ext}`;
  const { data, error } = await db().storage.from("zec-files").createSignedUploadUrl(path);
  if (error || !data) return { error: "Upload could not start. Please try again." };
  return { path, token: data.token };
}

/** A short-lived link to one of this teacher's own documents. */
export async function teacherFileLink(submissionId: string, which: "questions" | "scheme"): Promise<string | null> {
  const me = await requireTeacher();
  if (!UUID.test(submissionId)) return null;
  const { data } = await db()
    .from("zec_submissions")
    .select("teacher_id, qp:zec_papers!zec_submissions_question_paper_id_fkey(storage_path), sp:zec_papers!zec_submissions_scheme_paper_id_fkey(storage_path)")
    .eq("id", submissionId)
    .maybeSingle();
  if (!data || data.teacher_id !== me.id) return null;
  const p = ((which === "questions" ? data.qp : data.sp) as unknown as { storage_path: string } | null)?.storage_path;
  if (!p) return null;
  return (await db().storage.from("zec-files").createSignedUrl(p, 600)).data?.signedUrl ?? null;
}

async function registerUpload(path: string, kind: "questions" | "scheme", title: string): Promise<string | null> {
  if (!PAPER.test(path)) return null;
  // The file must really be in storage (the browser uploaded it with the ticket).
  const dir = path.slice(0, path.lastIndexOf("/"));
  const { data: found } = await db().storage.from("zec-files").list(dir, { search: path.slice(dir.length + 1), limit: 1 });
  if (!found?.length) return null;
  const { data, error } = await db().from("zec_papers").insert({ kind, title: title.slice(0, 160), storage_path: path }).select("id").single();
  return error || !data ? null : data.id;
}

// ---------- submissions

const EDITABLE = ["draft", "rejected_no_scheme", "returned"];

export async function saveSubmission(_: TState, f: FormData): Promise<TState> {
  const me = await requireTeacher();
  if (me.status !== "approved") return { error: "Your account is not active, so you cannot submit examinations." };
  const s = db();
  const intent = text(f, "intent") === "submit" ? "submit" : "draft";
  const id = text(f, "id");
  const subjectId = text(f, "subject");
  const classId = text(f, "class");
  const title = text(f, "title").slice(0, 160);
  const instructions = text(f, "instructions").slice(0, 4000);
  const start = ghanaTime(text(f, "start"));
  const duration = Number(text(f, "duration")) || null;
  const catchup = Math.min(7, Math.max(0, Math.round(Number(text(f, "catchup")) || 0)));
  const qpath = text(f, "qpath");
  const spath = text(f, "spath");
  const rights = f.get("rights") === "yes";
  const inPaper = f.get("in_paper") === "yes";

  if (title.length < 2) return { error: "Give the examination a title." };
  const subjects = await allowedSubjects(me.id);
  if (!subjects.some((x) => x.id === subjectId)) return { error: "Choose one of your subjects." };
  const { data: cls } = await s.from("zec_classes").select("id").eq("id", UUID.test(classId) ? classId : "00000000-0000-0000-0000-000000000000").eq("is_active", true).maybeSingle();
  if (!cls) return { error: "Choose the class: B7, B8 or B9." };
  if (duration !== null && (!Number.isInteger(duration) || duration < 5 || duration > 600)) return { error: "Duration must be between 5 and 600 minutes." };

  let row: { id: string; ref_no: string; status: string; submitted_at: string | null; question_paper_id: string | null; scheme_paper_id: string | null; round?: number } | null = null;
  if (UUID.test(id)) {
    const { data } = await s.from("zec_submissions").select("id, ref_no, status, submitted_at, question_paper_id, scheme_paper_id, teacher_id, round").eq("id", id).maybeSingle();
    if (!data || data.teacher_id !== me.id) return { error: "Submission not found." };
    if (!EDITABLE.includes(data.status)) return { error: "This submission is with the administrator and cannot be changed now." };
    row = data;
  }

  const fields: Record<string, unknown> = {
    subject_id: subjectId,
    class_id: classId,
    title,
    instructions,
    preferred_start: start?.toISOString() ?? null,
    preferred_duration: duration,
    catchup_days: catchup,
    rights_confirmed: rights,
    scheme_in_paper: inPaper,
    updated_at: new Date().toISOString(),
  };
  if (!row) {
    for (let i = 0; i < 5 && !row; i++) {
      const { data, error } = await s
        .from("zec_submissions")
        .insert({ ...fields, ref_no: `SUB-${randomCode(6)}`, teacher_id: me.id })
        .select("id, ref_no, status, submitted_at, question_paper_id, scheme_paper_id")
        .single();
      if (data) row = data;
      else if (error?.code !== "23505") return { error: "Could not save. Please try again." };
    }
    if (!row) return { error: "Could not save. Please try again." };
    await submissionEvent(row.id, "teacher", "created");
  }

  const rowId = row.id;
  const fail = (msg: string): never => redirect(`/zec/teacher/submit?id=${rowId}&problem=${encodeURIComponent(msg)}`);
  const replaced: Record<string, string | null> = {};
  if (qpath) {
    const pid = await registerUpload(qpath, "questions", `${row.ref_no} question paper`);
    if (!pid) return fail("The question paper upload was not found. Choose the file again.");
    replaced.previous_question_paper = row.question_paper_id;
    fields.question_paper_id = pid;
  }
  if (spath) {
    const pid = await registerUpload(spath, "scheme", `${row.ref_no} marking scheme`);
    if (!pid) return fail("The marking scheme upload was not found. Choose the file again.");
    replaced.previous_scheme = row.scheme_paper_id;
    fields.scheme_paper_id = pid;
  }
  const hasQ = Boolean(fields.question_paper_id ?? row.question_paper_id);
  // The marking scheme may be its own file, or inside the question paper.
  const hasS = inPaper || Boolean(fields.scheme_paper_id ?? row.scheme_paper_id);
  if (qpath || spath) await submissionEvent(row.id, "teacher", "document uploaded", "", { ...replaced, question_paper: qpath ? fields.question_paper_id : undefined, scheme: spath ? fields.scheme_paper_id : undefined });

  if (intent === "draft") {
    await s.from("zec_submissions").update(fields).eq("id", row.id);
    revalidatePath("/zec/teacher", "layout");
    redirect(`/zec/teacher/submissions/${row.id}?saved=1`);
  }

  // Submitting.
  if (!hasQ) {
    await s.from("zec_submissions").update(fields).eq("id", row.id);
    return fail("Upload the question paper (PDF or Word) before submitting. Your other details were saved.");
  }
  if (!start || !duration) {
    await s.from("zec_submissions").update(fields).eq("id", row.id);
    return fail("Choose your preferred date, start time and duration before submitting. Your other details were saved.");
  }
  if (!rights) {
    await s.from("zec_submissions").update(fields).eq("id", row.id);
    return fail("Tick the box to confirm the paper is your own work and may be kept in the ZIVA question bank. Your other details were saved.");
  }
  const now = new Date().toISOString();
  if (!hasS) {
    // Rule: the paper is kept, but without a marking scheme it is rejected until the scheme is added.
    await s.from("zec_submissions").update({ ...fields, status: "rejected_no_scheme", submitted_at: row.submitted_at ?? now }).eq("id", row.id);
    await submissionEvent(row.id, "system", "rejected: no marking scheme", "A marking scheme is compulsory.");
    await notifyTeacher(
      me.id,
      `Marking scheme needed: ${title}`,
      "Your question paper was received and kept, but a marking scheme is compulsory. Open the submission and upload the marking scheme to send it for review.",
      `/zec/teacher/submissions/${row.id}`,
    );
    revalidatePath("/zec/teacher", "layout");
    redirect(`/zec/teacher/submissions/${row.id}`);
  }

  const slot = await findSlot(classId, start, duration);
  const again = Boolean(row.submitted_at);
  await s
    .from("zec_submissions")
    .update({
      ...fields,
      status: again ? "resubmitted" : "pending_review",
      submitted_at: row.submitted_at ?? now,
      // A corrected version is a new review round: reviewers score it afresh.
      round: again ? (row.round ?? 1) + 1 : (row.round ?? 1),
      director_view: null,
      director_reason: "",
      admin_comment: "",
      proposed_start: slot.start.toISOString(),
      proposed_reason: slot.reason,
      teacher_response: null,
      teacher_response_at: null,
    })
    .eq("id", row.id);
  await submissionEvent(row.id, "teacher", again ? "resubmitted" : "submitted", "", { preferred_start: start.toISOString(), duration });
  if (slot.moved) {
    await submissionEvent(row.id, "system", "time changed by timetable checker", slot.reason, { from: start.toISOString(), to: slot.start.toISOString() });
    await notifyTeacher(
      me.id,
      `New time proposed: ${title}`,
      `${slot.reason} The new time is ${showTime(slot.start)}. Please accept or reject it. The administrator keeps the final timetable.`,
      `/zec/teacher/submissions/${row.id}`,
    );
  }
  await alertAdmin(`Teacher examination ${again ? "resubmitted" : "submitted"}: "${title}" (${row.ref_no}).`);
  await notifyReviewers(subjectId, me.id, row.id, title, again);
  revalidatePath("/zec/teacher", "layout");
  redirect(`/zec/teacher/submissions/${row.id}`);
}

/** The teacher accepts or rejects the system's new time. Either way the system time stands; the answer is recorded. */
export async function respondToTime(f: FormData) {
  const me = await requireTeacher();
  const id = text(f, "id");
  const answer = text(f, "answer");
  if (!UUID.test(id) || !["accepted", "rejected"].includes(answer)) return;
  const { data } = await db().from("zec_submissions").select("teacher_id, status").eq("id", id).maybeSingle();
  if (!data || data.teacher_id !== me.id) return;
  await db().from("zec_submissions").update({ teacher_response: answer, teacher_response_at: new Date().toISOString() }).eq("id", id);
  await submissionEvent(id, "teacher", `new time ${answer}`);
  revalidatePath(`/zec/teacher/submissions/${id}`);
}

/** Deletes an unsent draft (nothing was submitted, so nothing is lost from the bank). */
export async function withdrawDraft(f: FormData) {
  const me = await requireTeacher();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  await db().from("zec_submissions").delete().eq("id", id).eq("teacher_id", me.id).eq("status", "draft").is("submitted_at", null);
  redirect("/zec/teacher/home");
}
