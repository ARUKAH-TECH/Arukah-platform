import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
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
    s.from("zec_learners").select("id, ziva_id, full_name, school, class_id, zec_classes(name)").in("status", ["approved", "inactive"]).not("ziva_id", "is", null).order("ziva_id"),
    s.from("zec_exams").select("id, class_id, opens_at").in("status", ["published", "closed"]).gte("opens_at", from.toISOString()).lt("opens_at", end.toISOString()),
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

/** The certificate as a landscape A4 PDF. */
export async function certificatePdf(c: { cert_no: string; name_on_cert: string; ziva_id: string; school: string; class_name: string; period: string; level: string; issued_at: string; stats: Record<string, number | null> }) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const serif = await doc.embedFont(StandardFonts.TimesRomanBold);
  const W = 842;
  const H = 595;
  const page = doc.addPage([W, H]);
  const NAVY = rgb(0.043, 0.239, 0.569);
  const GOLD = rgb(0.85, 0.65, 0.05);
  const tone = c.level === "gold" ? GOLD : c.level === "silver" ? rgb(0.55, 0.57, 0.6) : rgb(0.7, 0.42, 0.2);
  const clean = (s: string) => s.replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
  const centre = (t: string, y: number, size: number, f = font, color = rgb(0.12, 0.12, 0.12)) => {
    const s = clean(t);
    page.drawText(s, { x: (W - f.widthOfTextAtSize(s, size)) / 2, y, size, font: f, color });
  };
  page.drawRectangle({ x: 18, y: 18, width: W - 36, height: H - 36, borderColor: NAVY, borderWidth: 6 });
  page.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: tone, borderWidth: 2 });
  page.drawText("ZEC", { x: 250, y: 160, size: 260, font: bold, color: NAVY, opacity: 0.05 });
  try {
    const logo = await doc.embedJpg(await readFile(join(process.cwd(), "public/branding/ziva/ziva-logo.jpg")));
    page.drawImage(logo, { x: W / 2 - 32, y: H - 120, width: 64, height: 64 * (logo.height / logo.width) });
  } catch {
    /* logo optional */
  }
  centre("ZIVA EXAMINATION CONSULT (ZEC)", H - 145, 18, bold, NAVY);
  centre("CERTIFICATE OF CONSISTENCY", H - 185, 30, serif, tone);
  centre(`${(LEVELS[c.level as Level]?.label ?? c.level).toUpperCase()} AWARD`, H - 212, 13, bold, tone);
  centre("This is to certify that", H - 250, 13, italic);
  centre(c.name_on_cert, H - 292, 32, serif, NAVY);
  page.drawLine({ start: { x: W / 2 - 220, y: H - 302 }, end: { x: W / 2 + 220, y: H - 302 }, thickness: 1, color: tone });
  centre(`ZEC ID ${c.ziva_id} · ${c.school}${c.class_name ? ` · ${c.class_name}` : ""}`, H - 324, 11.5);
  centre(`showed consistent effort in ZEC examinations and practice during ${periodTitle(c.period)}`, H - 352, 13, italic);
  const st = c.stats;
  centre(
    `${st.examsSet ? `Examinations written: ${st.examsWritten} of ${st.examsSet}` : "Practice-based award"} · Weeks with practice: ${st.weeks} of ${st.totalWeeks}`,
    H - 376,
    11,
  );
  page.drawLine({ start: { x: 110, y: 128 }, end: { x: 330, y: 128 }, thickness: 0.8, color: rgb(0.3, 0.3, 0.3) });
  page.drawText(clean(DIRECTOR), { x: 110, y: 112, size: 12, font: bold });
  page.drawText("Director, ZIVA EXAMINATION CONSULT", { x: 110, y: 97, size: 10, font });
  const issued = new Date(c.issued_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" });
  page.drawText(`Issued: ${issued}`, { x: 520, y: 128, size: 10.5, font });
  page.drawText(`Certificate no.: ${c.cert_no}`, { x: 520, y: 112, size: 10.5, font: bold });
  page.drawText("Check it at zivarukah.com/zec/verify", { x: 520, y: 97, size: 10, font, color: NAVY });
  centre(
    "A ZEC certificate of consistency. ZEC is a private examination-practice service, not GES, NaCCA or WAEC; this is not an official examination certificate.",
    50,
    8,
    font,
    rgb(0.4, 0.4, 0.4),
  );
  return Buffer.from(await doc.save());
}
