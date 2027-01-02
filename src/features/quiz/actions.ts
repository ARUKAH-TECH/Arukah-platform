"use server";

import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/server/auth";
import { getQuizEventByLink, isQuizOpen, quizDb } from "@/server/quiz";
import { KINDS, kindOf, QUIZ_PHONE, rolesOf } from "@/features/quiz/shared";

const s = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, max);

/** "024 000 0000" or "+233 24 000 0000" → "0240000000", or null. */
function phone(v: string) {
  const d = v.replace(/\D+/g, "");
  if (/^0\d{9}$/.test(d)) return d;
  if (/^233\d{9}$/.test(d)) return `0${d.slice(3)}`;
  return null;
}

export type RegisterResult = { error: string } | { slip: string };

/** A school, church or group registers. Accepted at once when the town is on the event's list. */
export async function registerSchool(form: FormData): Promise<RegisterResult> {
  const event = await getQuizEventByLink(s(form, "link", 40));
  if (!event) return { error: "This link is not correct. Please use the link in your letter." };
  if (!isQuizOpen(event)) return { error: "Registration is closed." };
  if (s(form, "website", 50)) return { error: "Registration could not be completed." }; // hidden box that only robots fill
  const k = kindOf(event.kind);
  const org = k.org.toLowerCase();

  const town = s(form, "town", 60);
  if (event.towns.length ? !event.towns.includes(town) : town.length < 2) return { error: event.towns.length ? "Please choose your town from the list." : "Please type your town." };
  const school_name = s(form, "school_name", 120);
  const name_key = school_name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (name_key.length < 3) return { error: `Please type the full name of your ${org}.` };
  const head_name = s(form, "head_name", 100);
  const teacher_name = s(form, "teacher_name", 100);
  if (head_name.length < 3) return { error: `Please type the full name: ${k.head}.` };
  if (teacher_name.length < 3) return { error: `Please type the full name: ${k.teacher}.` };
  const head_phone = phone(s(form, "head_phone", 20));
  const teacher_phone = phone(s(form, "teacher_phone", 20));
  if (!head_phone) return { error: `Please check this phone number: ${k.head}. It should have 10 digits.` };
  if (!teacher_phone) return { error: `Please check this phone number: ${k.teacher}. It should have 10 digits.` };
  const learners = rolesOf(event).map((role, i) => ({ role, name: s(form, `learner_${i}`, 100), class_level: s(form, `class_${i}`, 40) }));
  for (const l of learners) {
    if (l.name.length < 3) return { error: `Please type the full name for "${l.role}".` };
    if (event.groups.length ? !event.groups.includes(l.class_level) : l.class_level) return { error: `Please choose the class or age group for "${l.role}".` };
  }
  if (new Set(learners.map((l) => l.name.toLowerCase())).size < learners.length) return { error: "The same person is entered twice. Please check the names." };
  if (form.get("consent") !== "yes") return { error: "Please confirm the written consent." };

  // A simple brake against robots: far more than a real hour of registrations.
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await quizDb().from("quiz_schools").select("id", { count: "exact", head: true }).eq("event_id", event.id).gte("created_at", since);
  if ((count ?? 0) >= 40) return { error: `Too many registrations at the moment. Please try again later or call ${QUIZ_PHONE}.` };

  const { data, error } = await quizDb()
    .from("quiz_schools")
    .insert({ event_id: event.id, town, school_name, name_key, landmark: s(form, "landmark", 120), head_name, head_phone, teacher_name, teacher_phone, learners })
    .select("slip_token")
    .single();
  if (error?.code === "23505") return { error: `This ${org} is already registered. For a correction, or if it was not you, call or WhatsApp ${QUIZ_PHONE}.` };
  if (error || !data) return { error: `Something went wrong and nothing was saved. Please try again or call ${QUIZ_PHONE}.` };
  revalidatePath("/admin/quiz");
  return { slip: data.slip_token as string };
}

// ---------- owner only

const ID = /^[0-9a-f-]{36}$/;

const lines = (f: FormData, k: string, max: number, n: number) =>
  [...new Set(String(f.get(k) ?? "").split("\n").map((t) => t.normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, max)).filter(Boolean))].slice(0, n);

const whole = (f: FormData, k: string, min: number, max: number) => {
  const v = Number(s(f, k, 6));
  return s(f, k, 6) && Number.isInteger(v) && v >= min && v <= max ? v : null;
};

export type SaveResult = { error: string } | { id: string };

/** Adds a competition, or saves changes to one. A new one starts closed unless "open" is ticked. */
export async function saveQuizEvent(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const id = s(form, "id", 36);
  if (id && !ID.test(id)) return { error: "This competition was not found." };
  const kind = s(form, "kind", 30);
  const name = s(form, "name", 120);
  const code = s(form, "code", 16).toUpperCase().replace(/[^A-Z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  const team_size = whole(form, "team_size", 1, 6);
  const reserves = whole(form, "reserves", 0, 2);
  const placesText = s(form, "places", 6);
  const places = whole(form, "places", 1, 500);
  const closes = s(form, "closes_on", 10);
  const groups = lines(form, "groups", 40, 15);
  if (!KINDS.some((k) => k.id === kind)) return { error: "Please choose the type of competition." };
  if (name.length < 5) return { error: "Please type the full name of the competition." };
  if (!/^[A-Z0-9][A-Z0-9-]{1,15}$/.test(code)) return { error: "Please type a short code, for example BIBLE-2027." };
  if (team_size === null) return { error: "The team should have 1 to 6 people." };
  if (reserves === null) return { error: "Reserves should be 0, 1 or 2." };
  if (placesText && places === null) return { error: "Places should be a number from 1 to 500, or left empty." };

  let fixed: { kind: string; code: string } | null = null;
  if (id) {
    const { count, error } = await quizDb().from("quiz_schools").select("id", { count: "exact", head: true }).eq("event_id", id);
    if (error) return { error: "Could not check the registrations. Nothing was saved." };
    // Letters are already printed with these, so they stay as they are.
    if (count) {
      const { data } = await quizDb().from("quiz_events").select("kind, code").eq("id", id).single();
      fixed = data;
    }
  }
  const row = {
    kind,
    name,
    code,
    ...(fixed ?? {}),
    is_open: form.get("is_open") === "yes",
    closes_on: /^\d{4}-\d{2}-\d{2}$/.test(closes) ? closes : null,
    event_when: s(form, "event_when", 80),
    venue: s(form, "venue", 120),
    fee: s(form, "fee", 80),
    info: String(form.get("info") ?? "").normalize("NFKC").trim().slice(0, 800),
    towns: lines(form, "towns", 60, 60),
    groups,
    team_size,
    reserves,
    places,
    photo_medal: form.get("photo_medal") === "yes",
    updated_at: new Date().toISOString(),
  };
  const q = id ? quizDb().from("quiz_events").update(row).eq("id", id) : quizDb().from("quiz_events").insert(row);
  const { data, error } = await q.select("id").single();
  if (error?.code === "23505") return { error: `The code ${row.code} is already used by another competition. Please choose a different one.` };
  if (error || !data) return { error: "Something went wrong and nothing was saved." };
  await audit(id ? "quiz.event_saved" : "quiz.event_added", { id: data.id, open: row.is_open });
  revalidatePath("/admin/quiz");
  return { id: data.id as string };
}

/** Deletes a competition that nobody has registered for. */
export async function removeQuizEvent(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 36);
  if (!ID.test(id)) return;
  const { error } = await quizDb().from("quiz_events").delete().eq("id", id); // the database refuses if there are registrations
  if (error) throw new Error("The competition was not deleted. Remove its registrations first.");
  await audit("quiz.event_removed", { id });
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

/** Removes a registration so that the school, church or group can register again. */
export async function removeQuizSchool(form: FormData) {
  await requireAdmin();
  const id = s(form, "id", 36);
  if (!ID.test(id)) return;
  const { error } = await quizDb().from("quiz_schools").delete().eq("id", id);
  if (error) throw new Error("The registration was not removed.");
  await audit("quiz.school_removed", { id });
  revalidatePath("/admin/quiz");
}
