import "server-only";
import { createServiceClient } from "@/lib/supabase/service";

// ZEC Inter-Schools Quiz and Skills Challenge registration (29 Dec 2026).
// The quiz_ tables are closed to the browser; only these server functions reach them.

export type QuizSettings = { link_token: string; is_open: boolean; closes_on: string | null; event_when: string; venue: string; towns: string[] };
export type QuizLearner = { role: string; name: string; class_level: string };
export type QuizSchool = {
  id: string;
  seq: number;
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

const SCHOOL_COLUMNS = "id, seq, slip_token, town, school_name, landmark, head_name, head_phone, teacher_name, teacher_phone, learners, letter_received_at, created_at";

export function quizDb() {
  return createServiceClient();
}

export async function getQuizSettings(): Promise<QuizSettings | null> {
  const { data, error } = await quizDb().from("quiz_settings").select("link_token, is_open, closes_on, event_when, venue, towns").eq("id", 1).maybeSingle();
  if (error) throw new Error("Could not read the quiz settings.");
  return (data as QuizSettings | null) ?? null;
}

/** Ghana time is UTC all year. The closing date itself is still open. */
export function isQuizOpen(s: QuizSettings) {
  return s.is_open && (!s.closes_on || new Date().toISOString().slice(0, 10) <= s.closes_on);
}

export async function getQuizSchools(): Promise<QuizSchool[]> {
  const { data, error } = await quizDb().from("quiz_schools").select(SCHOOL_COLUMNS).order("seq");
  if (error) throw new Error("Could not read the registered schools.");
  return (data ?? []) as QuizSchool[];
}

export async function getQuizSchoolBySlip(slip: string): Promise<QuizSchool | null> {
  if (!/^[0-9a-f]{24}$/.test(slip)) return null;
  const { data, error } = await quizDb().from("quiz_schools").select(SCHOOL_COLUMNS).eq("slip_token", slip).maybeSingle();
  if (error) throw new Error("Could not read this registration.");
  return (data as QuizSchool | null) ?? null;
}
