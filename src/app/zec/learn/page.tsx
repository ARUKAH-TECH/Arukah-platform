import type { Metadata } from "next";
import Link from "next/link";
import { db, requireLearner } from "@/server/zec/core";
import { beceDate } from "@/server/zec/fees";
import { BeceCountdown } from "@/features/zec/BeceCountdown";

export const metadata: Metadata = { title: "Learn and practise" };
export const dynamic = "force-dynamic";

const TILES: [string, string, string, string][] = [
  ["📜", "Past Questions", "/zec/learn/search?collection=past", "bg-amber-100 text-amber-950"],
  ["✏️", "Practice Questions", "/zec/learn/search?collection=official", "bg-sky-100 text-sky-950"],
  ["📝", "Mock Examinations", "/zec/home?tab=exams", "bg-indigo-100 text-indigo-950"],
  ["⏱", "Timed Tests", "/zec/learn/random?kind=timed", "bg-rose-100 text-rose-950"],
  ["🧭", "Topic Practice", "/zec/learn/topics", "bg-emerald-100 text-emerald-950"],
  ["❓", "Quizzes", "/zec/learn/random?kind=quiz", "bg-violet-100 text-violet-950"],
  ["🔁", "Revision Practice", "/zec/learn/performance#revise", "bg-orange-100 text-orange-950"],
  ["🎲", "Random Practice", "/zec/learn/random", "bg-teal-100 text-teal-950"],
  ["🔖", "Saved Questions", "/zec/learn/saved", "bg-yellow-100 text-yellow-950"],
  ["🕘", "My Learning History", "/zec/learn/history", "bg-slate-200 text-slate-900"],
  ["📈", "My Performance", "/zec/learn/performance", "bg-lime-100 text-lime-950"],
  ["🔎", "Search Questions", "/zec/learn/search", "bg-cyan-100 text-cyan-950"],
];

export default async function Learn({ searchParams }: PageProps<"/zec/learn">) {
  const me = await requireLearner();
  const problem = (await searchParams).problem;
  const [{ count }, bece, { data: myClass }] = await Promise.all([
    db().from("zec_practice_answers").select("id", { count: "exact", head: true }).eq("learner_id", me.id),
    beceDate(),
    db().from("zec_classes").select("code").eq("id", me.class_id).maybeSingle(),
  ]);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-foreground/60">
            {me.ziva_id} · {me.class_name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight">Learn &amp; practise</h1>
        </div>
        <Link href="/zec/home" className="text-sm underline">
          My dashboard
        </Link>
      </div>
      {myClass?.code === "B9" && <BeceCountdown target={bece.toISOString()} compact />}
      {typeof problem === "string" && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{problem.slice(0, 200)}</p>}
      <p className="text-sm text-foreground/75">
        {count ? `You have answered ${count} practice question${count === 1 ? "" : "s"}. ` : ""}Practice never changes your examination results.
      </p>
      <nav className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Practice">
        {TILES.map(([icon, label, href, tone]) => (
          <Link key={label} href={href} className={`flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl p-3 text-center font-semibold shadow-sm ${tone}`}>
            <span className="text-3xl" aria-hidden="true">
              {icon}
            </span>
            {label}
          </Link>
        ))}
      </nav>
      <p className="text-xs leading-5 text-foreground/60">
        Past-question years are shown only when ZEC has checked them. Questions marked &quot;AI practice&quot; are unverified practice questions, not official
        or past examination questions.
      </p>
    </div>
  );
}
