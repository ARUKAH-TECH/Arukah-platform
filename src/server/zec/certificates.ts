import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { drawCertificate } from "@/server/zec/certificateDesign";
import { db, randomCode } from "@/server/zec/core";

// ZEC certificates of consistency, every calendar quarter (owner's decision, 10 Dec 2026).
// Consistency, not ranking: any learner who writes most of their class's ZEC examinations and practises
// regularly can earn one. The Director approves the list; each certificate can be checked online by its number.

export const DIRECTOR = "Shepherd Justice Sarpong Oduro";
export const LEVELS = {
  gold: { label: "Gold", exams: 90, weeks: 10 },
  silver: { label: "Silver", exams: 85, weeks: 9 },
  bronze: { label: "Bronze", exams: 80, weeks: 8 },
} as const;
export type Level = keyof typeof LEVELS;

export const currentPeriod = (d = new Date()) => `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
export const previousPeriod = (d = new Date()) => currentPeriod(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 3, 1)));
export function periodBounds(p: string) {
  const [y, q] = [Number(p.slice(0, 4)), Number(p.slice(6))];
  return { from: new Date(Date.UTC(y, (q - 1) * 3, 1)), to: new Date(Date.UTC(y, q * 3, 1)) };
}
export function periodTitle(p: string) {
  const { from, to } = periodBounds(p);
  const m = (d: Date) => d.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  return `${m(from)} – ${m(new Date(to.getTime() - 86_400_000))} ${p.slice(0, 4)}`;
}

export type Candidate = {
  learnerId: string;
  zivaId: string;
  name: string;
  school: string;
  className: string;
  examsSet: number;
  examsWritten: number;
  examPct: number | null;
  weeks: number;
  totalWeeks: number;
  level: Level | null;
  issued: { cert_no: string; level: string; status: string } | null;
};

/** Works out every learner's consistency for a quarter (exams of their class written, weeks with practice). */
export async function candidates(period: string): Promise<Candidate[]> {
  const { from, to } = periodBounds(period);
  const end = new Date(Math.min(to.getTime(), Date.now()));
  const s = db();
  const [{ data: learners }, { data: exams }, { data: practice }, { data: certs }] = await Promise.all([
    s.from("zec_learners").select("id, ziva_id, full_name, school, class_id, zec_classes(name)").in("status", ["approved", "inactive"]).eq("is_monitor", false).not("ziva_id", "is", null).order("ziva_id"),
    s.from("zec_exams").select("id, class_id, opens_at").in("status", ["published", "closed"]).eq("is_trial", false).gte("opens_at", from.toISOString()).lt("opens_at", end.toISOString()),
    s.from("zec_practice_answers").select("learner_id, answered_at").gte("answered_at", from.toISOString()).lt("answered_at", to.toISOString()).limit(100000),
    s.from("zec_certificates").select("learner_id, cert_no, level, status").eq("period", period),
  ]);
  const examIds = (exams ?? []).map((e) => e.id);
  const { data: attempts } = examIds.length ? await s.from("zec_attempts").select("learner_id, exam_id").in("exam_id", examIds).eq("status", "submitted") : { data: [] };
  const totalWeeks = Math.max(1, Math.ceil((end.getTime() - from.getTime()) / (7 * 86_400_000)));
  const weekOf = (iso: string) => Math.floor((Date.parse(iso) - from.getTime()) / (7 * 86_400_000));
  const certOf = new Map((certs ?? []).map((c) => [c.learner_id, c]));
  return ((learners ?? []) as unknown as { id: string; ziva_id: string; full_name: string; school: string; class_id: string; zec_classes: { name: string } | null }[]).map((l) => {
    const set = (exams ?? []).filter((e) => e.class_id === l.class_id).map((e) => e.id);
    const written = new Set((attempts ?? []).filter((a) => a.learner_id === l.id && set.includes(a.exam_id)).map((a) => a.exam_id)).size;
    const weeks = new Set((practice ?? []).filter((p) => p.learner_id === l.id).map((p) => weekOf(p.answered_at))).size;
    const examPct = set.length ? Math.round((written / set.length) * 100) : null;
    // With no examinations for the class this quarter, practice alone decides.
    const meets = (lv: Level) => (examPct === null || examPct >= LEVELS[lv].exams) && weeks >= LEVELS[lv].weeks;
    const level: Level | null = meets("gold") ? "gold" : meets("silver") ? "silver" : meets("bronze") ? "bronze" : null;
    const c = certOf.get(l.id);
    return {
      learnerId: l.id,
      zivaId: l.ziva_id,
      name: l.full_name,
      school: l.school,
      className: l.zec_classes?.name ?? "",
      examsSet: set.length,
      examsWritten: written,
      examPct,
      weeks,
      totalWeeks,
      level,
      issued: c ? { cert_no: c.cert_no, level: c.level, status: c.status } : null,
    };
  });
}

export const newCertNo = (period: string) => `ZEC-C-${period.slice(2, 4)}Q${period.slice(6)}-${randomCode(6)}`;

/** The certificate as a landscape A4 PDF in the ZEC navy-and-gold design. */
export async function certificatePdf(c: { cert_no: string; name_on_cert: string; ziva_id: string; school: string; class_name: string; period: string; level: string; issued_at: string; stats: Record<string, number | null> }) {
  let logo: Uint8Array | null = null;
  try {
    logo = await readFile(join(process.cwd(), "public/branding/ziva/ziva-logo.jpg"));
  } catch {
    logo = null;
  }
  const st = c.stats;
  const pdf = await drawCertificate({
    certNo: c.cert_no,
    name: c.name_on_cert,
    zivaId: c.ziva_id,
    school: c.school,
    className: c.class_name,
    periodTitle: periodTitle(c.period),
    level: (["gold", "silver", "bronze"].includes(c.level) ? c.level : "bronze") as "gold" | "silver" | "bronze",
    issued: new Date(c.issued_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" }),
    statsLine: `${st.examsSet ? `Examinations written: ${st.examsWritten} of ${st.examsSet}` : "Practice-based award"}  |  Weeks with practice: ${st.weeks} of ${st.totalWeeks}`,
    director: DIRECTOR,
    logoJpg: logo,
  });
  return Buffer.from(pdf);
}

/** One learner's progress towards this quarter's certificate (for their own dashboard). */
export async function myProgress(learnerId: string, classId: string) {
  const period = currentPeriod();
  const { from, to } = periodBounds(period);
  const now = new Date();
  const s = db();
  const [{ data: exams }, { data: practice }] = await Promise.all([
    s.from("zec_exams").select("id").eq("class_id", classId).in("status", ["published", "closed"]).eq("is_trial", false).gte("opens_at", from.toISOString()).lt("opens_at", now.toISOString()),
    s.from("zec_practice_answers").select("answered_at").eq("learner_id", learnerId).gte("answered_at", from.toISOString()).lt("answered_at", to.toISOString()).limit(20000),
  ]);
  const ids = (exams ?? []).map((e) => e.id);
  const { data: att } = ids.length ? await s.from("zec_attempts").select("exam_id").eq("learner_id", learnerId).eq("status", "submitted").in("exam_id", ids) : { data: [] };
  const written = new Set((att ?? []).map((a) => a.exam_id)).size;
  const weeks = new Set((practice ?? []).map((p) => Math.floor((Date.parse(p.answered_at) - from.getTime()) / (7 * 86_400_000)))).size;
  const totalWeeks = Math.ceil((to.getTime() - from.getTime()) / (7 * 86_400_000));
  const examPct = ids.length ? Math.round((written / ids.length) * 100) : null;
  const meets = (lv: Level) => (examPct === null || examPct >= LEVELS[lv].exams) && weeks >= LEVELS[lv].weeks;
  const level: Level | null = meets("gold") ? "gold" : meets("silver") ? "silver" : meets("bronze") ? "bronze" : null;
  return { period, title: periodTitle(period), examsSet: ids.length, written, examPct, weeks, totalWeeks, level };
}
