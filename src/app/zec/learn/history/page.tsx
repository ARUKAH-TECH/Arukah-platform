import type { Metadata } from "next";
import Link from "next/link";
import { db, requireLearner } from "@/server/zec/core";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "My learning history" };
export const dynamic = "force-dynamic";

const SOURCE: Record<string, string> = { search: "Chosen from search", random: "Random practice", topic: "Topic practice", revision: "Revision", quiz: "Quiz", timed: "Timed test", saved: "Saved questions", retry: "Retry of mistakes" };

export default async function History() {
  const me = await requireLearner();
  const { data: sets } = await db()
    .from("zec_practice_sets")
    .select("ref, title, source, mode, status, score, max_score, created_at, question_ids")
    .eq("learner_id", me.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const show = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Accra" });
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">🕘 My learning history</h1>
      <p className="text-sm text-foreground/75">Only you (and the ZEC Director) can see this. Practice never changes your examination results.</p>
      <Card>
        {!(sets ?? []).length && <p className="text-sm text-foreground/70">No practice yet.</p>}
        <ul className="flex flex-col gap-2">
          {(sets ?? []).map((x) => (
            <li key={x.ref}>
              <Link href={`/zec/learn/set/${x.ref}`} className="block rounded-xl border border-black/10 p-3 text-sm dark:border-white/10">
                <span className="flex justify-between gap-2">
                  <strong>{x.title || "Practice"}</strong>
                  <span className="font-mono text-xs">{x.ref}</span>
                </span>
                <span className="block text-xs text-foreground/60">
                  {SOURCE[x.source] ?? x.source} · {(x.question_ids as string[]).length} questions · {show(x.created_at)}
                </span>
                <span className="block">
                  {x.status === "open" ? "▶ Not finished – tap to continue" : x.max_score ? `Score ${Number(x.score)}/${Number(x.max_score)} (${Math.round((Number(x.score) / Number(x.max_score)) * 100)}%)` : "Finished"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Link href="/zec/learn" className="text-center text-sm underline">
        Back to Learn &amp; practise
      </Link>
    </div>
  );
}
