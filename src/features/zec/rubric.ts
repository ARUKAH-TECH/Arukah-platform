// ZEC Examination Quality Assurance Standard (ZEC-EQAS): the 100-mark rubric.

export const RUBRIC: { key: string; label: string; max: number }[] = [
  { key: "curriculum", label: "NaCCA/GES (or stated) curriculum alignment", max: 20 },
  { key: "accuracy", label: "Accuracy of questions and answers", max: 15 },
  { key: "coverage", label: "Coverage of topics and strands", max: 15 },
  { key: "cognitive", label: "Cognitive level and thinking skills", max: 15 },
  { key: "clarity", label: "Clarity and quality of questions", max: 10 },
  { key: "marks_time", label: "Mark allocation and time suitability", max: 10 },
  { key: "fairness", label: "Fairness and learner suitability", max: 5 },
  { key: "diagrams", label: "Diagrams, illustrations and formatting", max: 5 },
  { key: "scheme", label: "Marking scheme quality", max: 5 },
];

/** Any one of these stops approval, whatever the score, until it is corrected. */
export const CRITICAL: { key: string; label: string }[] = [
  { key: "wrong_key", label: "Incorrect answer key" },
  { key: "curriculum_mismatch", label: "Serious curriculum mismatch" },
  { key: "ambiguity", label: "Unresolved ambiguity" },
  { key: "marks_inconsistent", label: "Inconsistent marks" },
  { key: "missing_pages", label: "Missing essential pages or diagrams" },
  { key: "unsafe_practical", label: "Unsafe practical instructions" },
  { key: "scheme_missing", label: "Missing or inadequate marking scheme" },
];

export const RECOMMEND: Record<string, string> = { approve: "Approve", correct: "Return for correction", reject: "Reject" };

export function band(total: number): { label: string; tone: string } {
  if (total >= 90) return { label: "Excellent", tone: "bg-green-100 text-green-900" };
  if (total >= 80) return { label: "Very Good", tone: "bg-green-100 text-green-900" };
  if (total >= 70) return { label: "Good", tone: "bg-blue-100 text-blue-900" };
  if (total >= 60) return { label: "Fair", tone: "bg-amber-100 text-amber-950" };
  return { label: "Not Approved", tone: "bg-red-100 text-red-900" };
}

export const criticalLabel = (k: string) => CRITICAL.find((c) => c.key === k)?.label ?? k;

/** Reads the rubric from a form: whole numbers within each criterion's maximum. */
export function readRubric(f: FormData): { scores: Record<string, number>; total: number; critical: string[] } | { error: string } {
  const scores: Record<string, number> = {};
  for (const c of RUBRIC) {
    const raw = String(f.get(`score_${c.key}`) ?? "").trim();
    const v = Number(raw);
    if (raw === "" || !Number.isInteger(v) || v < 0 || v > c.max) return { error: `Give "${c.label}" a whole number from 0 to ${c.max}.` };
    scores[c.key] = v;
  }
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  const critical = f
    .getAll("critical")
    .map(String)
    .filter((k) => CRITICAL.some((c) => c.key === k));
  return { scores, total, critical: [...new Set(critical)] };
}
