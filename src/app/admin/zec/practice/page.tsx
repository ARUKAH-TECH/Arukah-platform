import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC learner practice" };
export const dynamic = "force-dynamic";

// Practice records are kept apart from formal examination records; this page only reads them.
export default async function PracticeActivity() {
  const admin = await requireAdmin();
  const s = db();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [{ data: sets }, { data: answers }, { count: openQs }, { count: aiQs }] = await Promise.all([
    s.from("zec_practice_sets").select("ref, title, source, mode, status, score, max_score, created_at, zec_learners(ziva_id)").gte("created_at", since).order("created_at", { ascending: false }).limit(500),
    s.from("zec_practice_answers").select("is_correct, zec_questions(topic, zec_subjects(name))").gte("answered_at", since).limit(10000),
    s.from("zec_practice_questions").select("id", { count: "exact", head: true }),
    s.from("zec_questions").select("id", { count: "exact", head: true }).eq("collection", "ai"),
  ]);
  type Ans = { is_correct: boolean | null; zec_questions: { topic: string; zec_subjects: { name: string } | null } | null };
  const topic = new Map<string, { n: number; ok: number; marked: number }>();
  for (const a of (answers ?? []) as unknown as Ans[]) {
    const k = `${a.zec_questions?.zec_subjects?.name ?? "?"} – ${a.zec_questions?.topic || "no topic"}`;
    const v = topic.get(k) ?? { n: 0, ok: 0, marked: 0 };
    v.n++;
    if (a.is_correct !== null) v.marked++;
    if (a.is_correct) v.ok++;
    topic.set(k, v);
  }
  const learners = new Set(((sets ?? []) as unknown as { zec_learners: { ziva_id: string } | null }[]).map((x) => x.zec_learners?.ziva_id));
  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">🏋🏾 Learner practice (last 30 days)</h1>
      <ZecNav active="practice" />
      <section className={`${box} mt-6 text-sm`}>
        <p>
          Practice sets: <strong>{(sets ?? []).length}</strong> · learners practising: <strong>{learners.size}</strong> · answers: <strong>{(answers ?? []).length}</strong> ·
          questions open to practice now: <strong>{openQs ?? 0}</strong>
        </p>
        <p className="mt-1 text-foreground/70">
          AI-generated questions in the bank: {aiQs ?? 0}. AI question generation is not switched on (it needs a paid AI account and your decision on a spending
          limit), so there is no AI cost.
        </p>
      </section>
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Topics practised</h2>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-foreground/60">
              <th className="pr-2">Subject – topic</th>
              <th className="pr-2">Answers</th>
              <th>Correct (marked)</th>
            </tr>
          </thead>
          <tbody>
            {[...topic.entries()]
              .sort((a, b) => b[1].n - a[1].n)
              .slice(0, 40)
              .map(([k, v]) => (
                <tr key={k} className="border-t border-black/10 dark:border-white/10">
                  <td className="py-1 pr-2">{k}</td>
                  <td className="pr-2">{v.n}</td>
                  <td>{v.marked ? `${Math.round((v.ok / v.marked) * 100)}%` : "—"}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Recent practice sets</h2>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {((sets ?? []) as unknown as { ref: string; title: string; source: string; status: string; score: number | null; max_score: number | null; created_at: string; zec_learners: { ziva_id: string } | null }[])
            .slice(0, 50)
            .map((x) => (
              <li key={x.ref}>
                {when(x.created_at)} · {x.zec_learners?.ziva_id} · {x.title} ({x.source}) · {x.status === "open" ? "not finished" : x.max_score ? `${Number(x.score)}/${Number(x.max_score)}` : "finished"}
              </li>
            ))}
        </ul>
      </section>
    </AdminShell>
  );
}
