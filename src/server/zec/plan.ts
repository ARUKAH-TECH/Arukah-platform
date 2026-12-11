// Timer for each question. Every examination is written one question at a time.
//  - The paper is split into sections (A, B, …) by the question number each
//    section starts at; with no sections the whole paper is one section.
//  - Each section's minutes are shared among its questions by marks.
//  - Spare seconds carry to the next question: question i must be finished by
//    the sum of all shares up to and including i (counted on the server clock,
//    which pauses while the learner is offline).
// Headings are shown with their parts; drawing questions are done on paper and get no time.

export type Section = { name: string; from: string; minutes: number };
export type PlanQ = { id: string; parent_eq_id: string | null; label: string; qtype: string; marks: number; is_drawing: boolean };
export type PlanItem = { id: string; section: string; allotMs: number; endMs: number };

const num = (s: string) => {
  const n = parseInt(String(s).replace(/\D+/g, " ").trim().split(" ")[0] ?? "", 10);
  return Number.isFinite(n) ? n : 0;
};

/** Sections in order; a paper with none (or bad data) is one section of the whole duration. */
export function cleanSections(raw: unknown, durationMin: number): Section[] {
  const list = Array.isArray(raw) ? raw : [];
  const out = list
    .map((x) => x as Partial<Section>)
    .filter((x) => typeof x?.name === "string" && Number(x?.minutes) > 0)
    .map((x) => ({ name: String(x.name).slice(0, 10), from: String(x.from ?? ""), minutes: Math.round(Number(x.minutes)) }))
    .sort((a, b) => num(a.from) - num(b.from));
  return out.length ? out : [{ name: "A", from: "", minutes: durationMin }];
}

export function buildPlan(questions: PlanQ[], sectionsRaw: unknown, durationMin: number): PlanItem[] {
  const sections = cleanSections(sectionsRaw, durationMin);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const top = (q: PlanQ) => {
    let t = q;
    while (t.parent_eq_id && byId.get(t.parent_eq_id)) t = byId.get(t.parent_eq_id)!;
    return num(t.label);
  };
  const sectionOf = (q: PlanQ) => {
    const n = top(q);
    let s = sections[0];
    for (const x of sections) if (num(x.from) <= n) s = x;
    return s;
  };
  const items = questions.filter((q) => q.qtype !== "heading" && !q.is_drawing).map((q) => ({ q, s: sectionOf(q) }));
  const weight = (q: PlanQ) => (Number(q.marks) > 0 ? Number(q.marks) : 1);
  const totals = new Map<string, number>();
  for (const it of items) totals.set(it.s.name, (totals.get(it.s.name) ?? 0) + weight(it.q));
  let end = 0;
  return items.map(({ q, s }) => {
    const allotMs = Math.round((s.minutes * 60_000 * weight(q)) / (totals.get(s.name) || 1));
    end += allotMs;
    return { id: q.id, section: s.name, allotMs, endMs: end };
  });
}

/** Which question the learner is on, and how long is left for it. index === plan.length means "review and submit".
 *  Each question gets exactly its own share from the moment the learner reached it (startMs, on the exam clock);
 *  seconds not used are NOT carried to the next question. startMs null = older attempts (shares added up). */
export function position(plan: PlanItem[], elapsedMs: number, qIndex: number, startMs: number | null) {
  let index = Math.min(plan.length, Math.max(0, qIndex));
  let start = startMs ?? (index > 0 ? plan[index - 1]?.endMs ?? 0 : 0);
  let timedOut = false;
  while (index < plan.length && elapsedMs >= start + plan[index].allotMs) {
    start += plan[index].allotMs;
    index++;
    timedOut = true;
  }
  return { index, start, timedOut, left: index < plan.length ? Math.max(0, start + plan[index].allotMs - elapsedMs) : 0 };
}

/** Total minutes when sections are set (the paper's duration becomes their sum). */
export const sectionsMinutes = (sections: Section[]) => sections.reduce((n, s) => n + s.minutes, 0);
