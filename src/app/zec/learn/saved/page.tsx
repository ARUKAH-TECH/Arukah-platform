import type { Metadata } from "next";
import Link from "next/link";
import { db, requireLearner } from "@/server/zec/core";
import { COLLECTION_LABEL } from "@/server/zec/practice";
import { startChosen, toggleSaved } from "@/features/zec/practiceActions";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Saved questions" };
export const dynamic = "force-dynamic";

export default async function Saved({ searchParams }: PageProps<"/zec/learn/saved">) {
  const me = await requireLearner();
  const sp = await searchParams;
  const s = db();
  const { data: saved } = await s.from("zec_saved_questions").select("question_id, created_at").eq("learner_id", me.id).order("created_at", { ascending: false });
  const ids = (saved ?? []).map((x) => x.question_id);
  const { data: qs } = ids.length ? await s.from("zec_practice_questions").select("id, prompt, topic, collection, zec_subjects(name)").in("id", ids) : { data: [] };
  const rows = (qs ?? []) as unknown as { id: string; prompt: string; topic: string; collection: string; zec_subjects: { name: string } | null }[];
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">🔖 Saved questions</h1>
      {typeof sp.problem === "string" && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{sp.problem.slice(0, 200)}</p>}
      {!rows.length ? (
        <Card>
          <p className="text-sm text-foreground/70">Nothing saved yet. Tap &quot;Save&quot; on any practice question to keep difficult ones here.</p>
        </Card>
      ) : (
        <form action={startChosen} className="flex flex-col gap-3">
          <input type="hidden" name="source" value="saved" />
          <input type="hidden" name="from" value="/zec/learn/saved" />
          {rows.map((r) => (
            <div key={r.id} className="rounded-xl border border-black/10 bg-white p-3 text-sm dark:border-white/10 dark:bg-zinc-900">
              <label className="flex items-start gap-3">
                <input type="checkbox" name="q" value={r.id} defaultChecked className="mt-1 h-5 w-5 shrink-0" />
                <span>
                  <span className="block text-xs text-foreground/60">
                    {r.zec_subjects?.name} · {r.topic || "topic not set"} · {COLLECTION_LABEL[r.collection]}
                  </span>
                  <span className="line-clamp-3 whitespace-pre-line">{r.prompt}</span>
                </span>
              </label>
              <button formAction={toggleSaved} name="save" value={r.id} className="mt-1 text-xs underline">
                Remove from saved
              </button>
            </div>
          ))}
          <button name="mode" value="instant" className="rounded-full bg-[#0b3d91] px-5 py-3 font-semibold text-white">
            Practise the ticked questions
          </button>
        </form>
      )}
      {ids.length > rows.length && <p className="text-xs text-foreground/60">{ids.length - rows.length} saved question(s) are not open to practice right now.</p>}
      <Link href="/zec/learn" className="text-center text-sm underline">
        Back to Learn &amp; practise
      </Link>
    </div>
  );
}
