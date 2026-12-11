import "server-only";
import { db } from "@/server/zec/core";

// Monthly ZEC finance and teacher contribution records. Months are "YYYY-MM" in Ghana time (UTC).

export const EXPENSE_LABEL: Record<string, string> = {
  hosting: "Platform hosting",
  payment_processing: "Payment processing",
  administration: "Administration",
  savings: "Savings and future development",
  learner_support: "Learner support",
  other: "Other",
};

export const thisMonth = () => new Date().toISOString().slice(0, 7);
export const monthBounds = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return { from: new Date(Date.UTC(y, mo - 1, 1)).toISOString(), to: new Date(Date.UTC(y, mo, 1)).toISOString() };
};
export const monthTitle = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export type MonthMoney = {
  revenue: number;
  payments: number;
  paystack: number;
  expenses: number;
  available: number;
  allocation: number | null;
  approved: number;
  paid: number;
  balanceAfter: number;
  waiting: number;
};

/** Verified learner payments (by the day they were confirmed), charges, expenses and the appreciation allocation. */
export async function monthMoney(m: string): Promise<MonthMoney> {
  const s = db();
  const { from, to } = monthBounds(m);
  const [{ data: pays }, { data: exp }, { data: fm }, { data: appr }, { count: waiting }] = await Promise.all([
    s.from("zec_fee_payments").select("amount_ghs, fees_ghs").eq("status", "success").gte("paid_at", from).lt("paid_at", to),
    s.from("zec_expenses").select("amount_ghs").eq("month", m).eq("status", "active"),
    s.from("zec_finance_months").select("allocation_ghs").eq("month", m).maybeSingle(),
    s.from("zec_appreciation").select("approved_ghs, status").eq("month", m).in("status", ["approved", "paid"]),
    s.from("zec_fee_payments").select("id", { count: "exact", head: true }).eq("status", "pending").gte("created_at", from).lt("created_at", to),
  ]);
  const revenue = (pays ?? []).reduce((n, p) => n + Number(p.amount_ghs), 0);
  const paystack = (pays ?? []).reduce((n, p) => n + Number(p.fees_ghs ?? 0), 0);
  const expenses = (exp ?? []).reduce((n, e) => n + Number(e.amount_ghs), 0);
  const approved = (appr ?? []).reduce((n, a) => n + Number(a.approved_ghs ?? 0), 0);
  const paid = (appr ?? []).filter((a) => a.status === "paid").reduce((n, a) => n + Number(a.approved_ghs ?? 0), 0);
  const available = revenue - paystack - expenses;
  return {
    revenue,
    payments: (pays ?? []).length,
    paystack,
    expenses,
    available,
    allocation: fm?.allocation_ghs === null || fm?.allocation_ghs === undefined ? null : Number(fm.allocation_ghs),
    approved,
    paid,
    balanceAfter: available - approved,
    waiting: waiting ?? 0,
  };
}

export type Contribution = {
  teacherId: string;
  name: string;
  teacherNo: string | null;
  submitted: number;
  approved: number;
  avgScore: number | null;
  returned: number;
  reviews: number;
  learnersWrote: number;
  /** Quality-weighted points, used only to SUGGEST a share; the Director decides. */
  points: number;
};

/** What each active teacher contributed in a month. Quality counts more than quantity. */
export async function contributions(m: string, onlyTeacher?: string): Promise<Contribution[]> {
  const s = db();
  const { from, to } = monthBounds(m);
  let tq = s.from("zec_teachers").select("id, full_name, teacher_no").in("status", ["approved", "deactivated"]).eq("is_monitor", false);
  if (onlyTeacher) tq = tq.eq("id", onlyTeacher);
  const [{ data: teachers }, { data: events }, { data: reviews }, { data: exams }] = await Promise.all([
    tq,
    s.from("zec_submission_events").select("submission_id, action, at, zec_submissions(teacher_id, round)").gte("at", from).lt("at", to).in("action", ["submitted", "resubmitted", "approved", "returned for correction"]),
    s.from("zec_reviews").select("reviewer_id, kind").gte("updated_at", from).lt("updated_at", to).not("reviewer_id", "is", null),
    s.from("zec_exams").select("submission_id, opens_at, zec_attempts(status), zec_submissions!zec_exams_submission_id_fkey(teacher_id)").not("submission_id", "is", null).gte("opens_at", from).lt("opens_at", to),
  ]);
  type Ev = { submission_id: string; action: string; zec_submissions: { teacher_id: string | null; round: number } | null };
  const evs = (events ?? []) as unknown as Ev[];
  const approvedSubs = evs.filter((e) => e.action === "approved");
  // The quality score of each approved paper: the latest-round reviews (senior's, else the average, else the Director's).
  const ids = [...new Set(approvedSubs.map((e) => e.submission_id))];
  const { data: revs } = ids.length ? await s.from("zec_reviews").select("submission_id, round, kind, total").in("submission_id", ids) : { data: [] };
  const scoreOf = new Map<string, number>();
  for (const id of ids) {
    const r = (revs ?? []).filter((x) => x.submission_id === id);
    const top = Math.max(0, ...r.map((x) => x.round));
    const cur = r.filter((x) => x.round === top);
    const senior = cur.find((x) => x.kind === "senior");
    const plain = cur.filter((x) => x.kind === "review");
    const dir = cur.find((x) => x.kind === "director");
    const v = senior ? senior.total : plain.length ? plain.reduce((n, x) => n + x.total, 0) / plain.length : dir ? dir.total : null;
    if (v !== null) scoreOf.set(id, v);
  }
  type Ex = { submission_id: string; zec_attempts: { status: string }[]; zec_submissions: { teacher_id: string | null } | null };
  return (teachers ?? []).map((t) => {
    const mine = evs.filter((e) => e.zec_submissions?.teacher_id === t.id);
    const appr = [...new Set(mine.filter((e) => e.action === "approved").map((e) => e.submission_id))];
    const scores = appr.map((id) => scoreOf.get(id)).filter((v): v is number => v !== undefined);
    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    const reviewsDone = (reviews ?? []).filter((r) => r.reviewer_id === t.id).length;
    const wrote = ((exams ?? []) as unknown as Ex[])
      .filter((e) => e.zec_submissions?.teacher_id === t.id)
      .reduce((n, e) => n + (e.zec_attempts ?? []).filter((a) => a.status === "submitted").length, 0);
    // Each approved paper earns 10 points × its quality (score/100; 0.7 when not scored); each review 2 points.
    const points = appr.reduce((n, id) => n + 10 * ((scoreOf.get(id) ?? 70) / 100), 0) + 2 * reviewsDone;
    return {
      teacherId: t.id,
      name: t.full_name,
      teacherNo: t.teacher_no,
      submitted: new Set(mine.filter((e) => e.action === "submitted" || e.action === "resubmitted").map((e) => e.submission_id)).size,
      approved: appr.length,
      avgScore: avg,
      returned: mine.filter((e) => e.action === "returned for correction").length,
      reviews: reviewsDone,
      learnersWrote: wrote,
      points: Math.round(points * 10) / 10,
    };
  });
}
