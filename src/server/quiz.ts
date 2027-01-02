import "server-only";
import { createServiceClient } from "@/lib/supabase/service";

// Registration for competitions (29 Dec 2026; many events since 2 Jan 2027).
// The quiz_ tables are closed to the browser; only these server functions reach them.
// "School" in the table and field names also means a church or other group.

export type QuizEvent = {
  id: string;
  kind: string;
  name: string;
  code: string;
  link_token: string;
  is_open: boolean;
  closes_on: string | null;
  event_when: string;
  venue: string;
  fee: string;
  info: string;
  towns: string[];
  groups: string[];
  team_size: number;
  reserves: number;
  places: number | null;
  photo_medal: boolean;
};
export type QuizLearner = { role: string; name: string; class_level: string };
export type QuizSchool = {
  id: string;
  event_id: string;
  event_no: number;
  slip_token: string;
  town: string;
  school_name: string;
  landmark: string;
  head_name: string;
  head_phone: string;
  teacher_name: string;
  teacher_phone: string;
  learners: QuizLearner[];
  letter_received_at: string | null;
  created_at: string;
};

const EVENT_COLUMNS = "id, kind, name, code, link_token, is_open, closes_on, event_when, venue, fee, info, towns, groups, team_size, reserves, places, photo_medal";
const SCHOOL_COLUMNS = "id, event_id, event_no, slip_token, town, school_name, landmark, head_name, head_phone, teacher_name, teacher_phone, learners, letter_received_at, created_at";

export function quizDb() {
  return createServiceClient();
}

export async function getQuizEvents(): Promise<QuizEvent[]> {
  const { data, error } = await quizDb().from("quiz_events").select(EVENT_COLUMNS).order("created_at", { ascending: false });
  if (error) throw new Error("Could not read the competitions.");
  return (data ?? []) as QuizEvent[];
}

export async function getQuizEventByLink(link: string): Promise<QuizEvent | null> {
  if (!/^[0-9a-f]{18}$/.test(link)) return null;
  const { data, error } = await quizDb().from("quiz_events").select(EVENT_COLUMNS).eq("link_token", link).maybeSingle();
  if (error) throw new Error("Could not read this competition.");
  return (data as QuizEvent | null) ?? null;
}

/** Ghana time is UTC all year. The closing date itself is still open. */
export function isQuizOpen(e: QuizEvent) {
  return e.is_open && (!e.closes_on || new Date().toISOString().slice(0, 10) <= e.closes_on);
}

export async function getQuizSchools(eventId: string): Promise<QuizSchool[]> {
  const { data, error } = await quizDb().from("quiz_schools").select(SCHOOL_COLUMNS).eq("event_id", eventId).order("event_no");
  if (error) throw new Error("Could not read the registrations.");
  return (data ?? []) as QuizSchool[];
}

export async function getQuizSchoolBySlip(slip: string): Promise<{ school: QuizSchool; event: QuizEvent } | null> {
  if (!/^[0-9a-f]{24}$/.test(slip)) return null;
  const { data, error } = await quizDb().from("quiz_schools").select(SCHOOL_COLUMNS).eq("slip_token", slip).maybeSingle();
  if (error) throw new Error("Could not read this registration.");
  if (!data) return null;
  const school = data as QuizSchool;
  const { data: event, error: e2 } = await quizDb().from("quiz_events").select(EVENT_COLUMNS).eq("id", school.event_id).single();
  if (e2 || !event) throw new Error("Could not read this competition.");
  return { school, event: event as QuizEvent };
}
