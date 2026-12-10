import type { Metadata } from "next";
import Link from "next/link";
import { db, requireLearner } from "@/server/zec/core";
import { startPractice } from "@/features/zec/practiceActions";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Topic practice" };
export const dynamic = "force-dynamic";

export default async function Topics({ searchParams }: PageProps<"/zec/learn/topics">) {
  await requireLearner();
  const sp = await searchParams;
  const subjectId = typeof sp.subject === "string" ? sp.subject : "";
  const s = db();
  const { data: subjects } = await s.from("zec_subjects").select("id, name").eq("status", "active").order("name");
  const { data: qs } = subjectId ? await s.from("zec_practice_questions").select("strand, sub_strand, topic").eq("subject_id", subjectId).limit(3000) : { data: [] };
  // Class → Subject → Strand → Sub-strand → Topic, with how many questions each topic has.
  const tree = new Map<string, Map<string, Map<string, number>>>();
  for (const q of qs ?? []) {
    const st = q.strand || "Other";
    const ss = q.sub_strand || "";
    const tp = q.topic || "";
    if (!tp) continue;
    const a = tree.get(st) ?? new Map();
    const b = a.get(ss) ?? new Map();
    b.set(tp, (b.get(tp) ?? 0) + 1);
    a.set(ss, b);
    tree.set(st, a);
  }
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">🧭 Topic practice</h1>
      {typeof sp.problem === "string" && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{sp.problem.slice(0, 200)}</p>}
      <div className="flex flex-wrap gap-2">
        {(subjects ?? []).map((x) => (
          <Link
            key={x.id}
            href={`/zec/learn/topics?subject=${x.id}`}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${x.id === subjectId ? "bg-[#0b3d91] text-white" : "border border-black/15 dark:border-white/15"}`}
          >
            {x.name}
          </Link>
        ))}
      </div>
      {subjectId && !tree.size && <p className="text-sm text-foreground/70">No topics with practice questions in this subject yet.</p>}
      {[...tree.entries()].map(([strand, subs]) => (
        <Card key={strand} title={strand}>
          {[...subs.entries()].map(([sub, topics]) => (
            <div key={sub} className="mb-3">
              {sub && <p className="text-sm font-semibold text-foreground/70">{sub}</p>}
              <ul className="mt-1 flex flex-col gap-2">
                {[...topics.entries()].map(([topic, n]) => (
                  <li key={topic} className="flex items-center justify-between gap-2 rounded-xl border border-black/10 p-2 text-sm dark:border-white/10">
                    <span>
                      {topic} <span className="text-foreground/60">({n})</span>
                    </span>
                    <span className="flex gap-1">
                      <Link href={`/zec/learn/search?subject=${subjectId}&topic=${encodeURIComponent(topic)}&class=`} className="rounded-full border border-black/15 px-3 py-1 text-xs dark:border-white/15">
                        See all
                      </Link>
                      <form action={startPractice}>
                        <input type="hidden" name="source" value="topic" />
                        <input type="hidden" name="subject" value={subjectId} />
                        <input type="hidden" name="topic" value={topic} />
                        <input type="hidden" name="count" value={String(Math.min(10, n) >= 10 ? 10 : 5)} />
                        <input type="hidden" name="from" value={`/zec/learn/topics?subject=${subjectId}`} />
                        <button className="rounded-full bg-[#0b3d91] px-3 py-1 text-xs font-semibold text-white">Practise</button>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Card>
      ))}
      <Link href="/zec/learn" className="text-center text-sm underline">
        Back to Learn &amp; practise
      </Link>
    </div>
  );
}
