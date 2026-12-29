"use server";

import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/server/auth";
import { getQuizSettings, isQuizOpen, quizDb } from "@/server/quiz";
import { QUIZ_PHONE, QUIZ_ROLES } from "@/features/quiz/shared";

const s = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, max);

/** "024 000 0000" or "+233 24 000 0000" → "0240000000", or null. */
function phone(v: string) {
  const d = v.replace(/\D+/g, "");
  if (/^0\d{9}$/.test(d)) return d;
  if (/^233\d{9}$/.test(d)) return `0${d.slice(3)}`;
  return null;
}

export type RegisterResult = { error: string } | { slip: string };

/** A head registers a school. Accepted at once when the town is on the list. */
export async function registerSchool(form: FormData): Promise<RegisterResult> {
  const settings = await getQuizSettings();
  if (!settings || s(form, "link", 40) !== settings.link_token) return { error: "This link is not correct. Please use the link in your letter." };
  if (!isQuizOpen(settings)) return { error: "Registration is closed." };
  if (s(form, "website", 50)) return { error: "Registration could not be completed." }; // hidden box that only robots fill

  const town = s(form, "town", 60);
  if (!settings.towns.includes(town)) return { error: "Please choose your town from the list." };
  const school_name = s(form, "school_name", 120);
  const name_key = school_name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (name_key.length < 3) return { error: "Please type the full name of your school." };
  const head_name = s(form, "head_name", 100);
  const teacher_name = s(form, "teacher_name", 100);
  if (head_name.length < 3) return { error: "Please type the headteacher's full name." };
  if (teacher_name.length < 3) return { error: "Please type the accompanying teacher's full name." };
  const head_phone = phone(s(form, "head_phone", 20));
  const teacher_phone = phone(s(form, "teacher_phone", 20));
  if (!head_phone) return { error: "Please check the headteacher's phone number. It should have 10 digits." };
  if (!teacher_phone) return { error: "Please check the teacher's phone number. It should have 10 digits." };
  const learners = QUIZ_ROLES.map((role, i) => ({ role, name: s(form, `learner_${i}`, 100), class_level: s(form, `class_${i}`, 10) }));
  for (const l of learners) {
    if (l.name.length < 3) return { error: `Please type the learner's full name for "${l.role}".` };
    if (!["JHS 1", "JHS 2", "JHS 3"].includes(l.class_level)) return { error: `Please choose the class for "${l.role}".` };
  }
  if (new Set(learners.map((l) => l.name.toLowerCase())).size < learners.length) return { error: "Each learner can have only one role. Please check the names." };
  if (form.get("consent") !== "yes") return { error: "Please confirm that each parent or guardian has given written consent." };

  // A simple brake against robots: far more than a real hour of registrations.
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await quizDb().from("quiz_schools").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((count ?? 0) >= 40) return { error: `Too many registrations at the moment. Please try again later or call ${QUIZ_PHONE}.` };

  const { data, error } = await quizDb()
    .from("quiz_schools")
    .insert({ town, school_name, name_key, landmark: s(form, "landmark", 120), head_name, head_phone, teacher_name, teacher_phone, learners })
    .select("slip_token")
    .single();
  if (error?.code === "23505") return { error: `This school is already registered. For a correction, or if it was not you, call or WhatsApp ${QUIZ_PHONE}.` };
  if (error || !data) return { error: `Something went wrong and nothing was saved. Please try again or call ${QUIZ_PHONE}.` };
  revalidatePath("/admin/quiz");
  return { slip: data.slip_token as string };
}

// ---------- owner only

const ID = /^[0-9a-f-]{36}$/;

export async function saveQuizSettings(form: FormData) {
  await requireAdmin();
  const towns = [...new Set(String(form.get("towns") ?? "").split("\n").map((t) => t.replace(/\s+/g, " ").trim().slice(0, 60)).filter(Boolean))].slice(0, 40);
  const closes = s(form, "closes_on", 10);
  const { error } = await quizDb()
    .from("quiz_settings")
    .update({
      is_open: form.get("is_open") === "yes",
      closes_on: /^\d{4}-\d{2}-\d{2}$/.test(closes) ? closes : null,
      event_when: s(form, "event_when", 80),
      venue: s(form, "venue", 120),
      towns,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw new Error("The settings were not saved.");
  await audit("quiz.settings", { open: form.get("is_open") === "yes" });
  revalidatePath("/admin/quiz");
}

export async function setLetterReceived(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 36);
  if (!ID.test(id)) return;
  const { error } = await quizDb().from("quiz_schools").update({ letter_received_at: form.get("received") === "yes" ? new Date().toISOString() : null }).eq("id", id);
  if (error) throw new Error("The change was not saved.");
  revalidatePath("/admin/quiz");
}

/** Removes a registration so that the school can register again. */
export async function removeQuizSchool(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 36);
  if (!ID.test(id)) return;
  const { error } = await quizDb().from("quiz_schools").delete().eq("id", id);
  if (error) throw new Error("The school was not removed.");
  await audit("quiz.school_removed", { id });
  revalidatePath("/admin/quiz");
}
