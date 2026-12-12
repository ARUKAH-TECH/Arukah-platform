import "server-only";
import { db } from "@/server/zec/core";

// Timetable conflict checker and examination-length checker.
// Rules (owner's choices, 7 Dec 2026):
//  - Any day and time is allowed; the only rule is no overlap for the same class.
//  - An examination opens at its start time and closes after the start window
//    (minutes learners have to begin; set in Settings). A learner who starts at
//    the last minute still gets the full time, so the examination occupies
//    opens → closes + duration.
//  - Length = marks × minutes-per-mark for each question type (set in Settings).

export type Rates = Record<"mcq" | "tf" | "gap" | "short" | "essay" | "practical", number>;
export const DEFAULT_RATES: Rates = { mcq: 1, tf: 0.5, gap: 1, short: 1.5, essay: 2, practical: 2 };
export const RATE_LABELS: Record<keyof Rates, string> = {
  mcq: "Multiple choice",
  tf: "True / false",
  gap: "Fill in the gap",
  short: "Short answer",
  essay: "Long answer / essay",
  practical: "Practical (typed)",
};

export async function zecSettings(): Promise<{ rates: Rates; startWindow: number }> {
  const { data } = await db().from("zec_settings").select("key, value");
  const m = new Map((data ?? []).map((r) => [r.key, r.value]));
  const raw = (m.get("minutes_per_mark") ?? {}) as Partial<Rates>;
  const rates = { ...DEFAULT_RATES };
  for (const k of Object.keys(rates) as (keyof Rates)[]) {
    const v = Number(raw[k]);
    if (Number.isFinite(v) && v >= 0 && v <= 30) rates[k] = v;
  }
  const sw = Number(m.get("start_window_min"));
  return { rates, startWindow: Number.isFinite(sw) && sw >= 5 && sw <= 720 ? sw : 30 };
}

/** Suggested length in minutes, from the questions' types and marks. Drawing questions are done on paper and not counted. */
export function recommendedMinutes(questions: { qtype: string; marks: number; is_drawing: boolean }[], rates: Rates): number {
  let min = 0;
  for (const q of questions) {
    if (q.qtype === "heading" || q.is_drawing) continue;
    min += Number(q.marks) * (rates[q.qtype as keyof Rates] ?? 1);
  }
  return Math.min(600, Math.max(10, Math.ceil(min / 5) * 5));
}

/** The official length: the teacher's choice if it is reasonable, otherwise the suggested length. */
export function officialMinutes(proposed: number | null, recommended: number): { minutes: number; note: string } {
  if (!proposed) return { minutes: recommended, note: `No length was proposed, so ${recommended} minutes was set from the questions and marks.` };
  if (proposed < recommended)
    return { minutes: recommended, note: `${proposed} minutes is too short for these questions and marks. The examination length was set to ${recommended} minutes.` };
  if (proposed > Math.ceil(recommended * 1.5))
    return { minutes: recommended, note: `${proposed} minutes is much longer than these questions need. The examination length was set to ${recommended} minutes.` };
  return { minutes: proposed, note: "" };
}

const QUARTER = 15 * 60_000;
const roundUp = (ms: number) => Math.ceil(ms / QUARTER) * QUARTER;

export const showTime = (d: Date | string) =>
  new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" });

/**
 * The first free start time at or after `wanted` for this class, where the
 * whole window (duration + start window) overlaps no other examination for
 * the same class. Returns the clash that forced a move, if any.
 */
export async function findSlot(classId: string, wanted: Date, durationMin: number, ignoreExamId?: string): Promise<{ start: Date; moved: boolean; reason: string }> {
  const { startWindow } = await zecSettings();
  const lengthMs = (startWindow + durationMin) * 60_000;
  const earliest = roundUp(Date.now() + 30 * 60_000);
  let start = Math.max(wanted.getTime(), earliest);
  const tooSoon = start !== wanted.getTime();
  const { data } = await db()
    .from("zec_exams")
    .select("id, title, opens_at, closes_at, duration_min, zec_subjects(name)")
    .eq("class_id", classId)
    .eq("is_trial", false) // the Try Test is open all year and never blocks the timetable
    .in("status", ["draft", "published"])
    .gt("closes_at", new Date(start - 24 * 3600_000).toISOString())
    .order("opens_at");
  const busy = (data ?? []).filter((e) => e.id !== ignoreExamId).map((e) => ({ ...e, until: Date.parse(e.closes_at) + e.duration_min * 60_000 }));
  let first: string | null = null;
  for (let i = 0; i < 500; i++) {
    const end = start + lengthMs;
    const clash = busy.filter((e) => Date.parse(e.opens_at) < end && e.until > start);
    if (!clash.length) break;
    if (!first) {
      const c = clash[0];
      first = `${(c.zec_subjects as unknown as { name: string }).name}: "${c.title}" is already set for this class from ${showTime(c.opens_at)} until about ${showTime(new Date(c.until))}.`;
    }
    start = roundUp(Math.max(...clash.map((c) => c.until)));
  }
  const reason = first
    ? `The time you asked for clashes with another examination for the same learners. ${first}`
    : tooSoon
      ? "The time you asked for has passed or is too close, so the next available time was chosen."
      : "";
  return { start: new Date(start), moved: Boolean(first) || tooSoon, reason };
}

/** A clash message if this examination overlaps another published one for the same class. */
export async function clashFor(classId: string, opens: string, closes: string, examId: string, durationMin = 0): Promise<string | null> {
  const end = new Date(Date.parse(closes) + durationMin * 60_000).toISOString();
  const { data } = await db()
    .from("zec_exams")
    .select("id, title, opens_at, closes_at, duration_min")
    .eq("class_id", classId)
    .eq("is_trial", false)
    .eq("status", "published")
    .lt("opens_at", end)
    .gt("closes_at", new Date(Date.parse(opens) - 24 * 3600_000).toISOString());
  const other = (data ?? []).find((e) => e.id !== examId && Date.parse(e.closes_at) + e.duration_min * 60_000 > Date.parse(opens));
  return other ? `"${other.title}" is already set for this class from ${showTime(other.opens_at)} (closes ${showTime(other.closes_at)}).` : null;
}
