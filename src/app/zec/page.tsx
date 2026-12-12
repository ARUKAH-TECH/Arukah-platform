import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentLearner } from "@/server/zec/core";
import { LoginForm, button } from "@/features/zec/forms";
import { Card } from "./Card";
import { InstallZec } from "@/features/zec/ZecApp";

export const metadata: Metadata = {
  title: { absolute: "ZIVA EXAMINATION CONSULT (ZEC): BECE mock exams and practice for JHS learners" },
  description: "Online class tests, BECE mock examinations, past questions and topic practice for JHS 1–3 learners in Ghana. Sign in or register with ZIVA EXAMINATION CONSULT.",
  alternates: { canonical: "/zec" },
  robots: { index: true, follow: true },
};

const CATEGORIES = ["Class Tests", "Weekly Assessments", "Monthly Examinations", "Mock Examinations", "BECE Practice Examinations"];
const BENEFITS = [
  "Practise BECE-style questions in Creative Arts and Design and Career Technology",
  "Take each examination at any time within its open window, with your full time",
  "Answer on your phone or computer: type your answers or choose the correct option",
  "See your marks, grade, class position and the marking scheme when results are released",
  "Follow your progress across examinations and see where to improve",
];

export default async function ZecHome() {
  if (await currentLearner()) redirect("/zec/home");
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl bg-gradient-to-br from-[#0b3d91] to-[#1d5fc9] p-6 text-white shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wider text-[#f2b705]">Welcome</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Prepare for the BECE with confidence</h1>
        <p className="mt-3 leading-7 text-white/85">
          ZIVA EXAMINATION CONSULT (ZEC) is an online examination room for JHS learners. Write class tests, mock examinations and BECE practice papers on your
          phone, get them marked, and see exactly where to improve.
        </p>
      </section>

      <div className="grid gap-5 sm:grid-cols-2">
        <Card title="Sign in: learners and teachers">
          <LoginForm />
        </Card>
        <Card title="New learner?">
          <p className="text-sm leading-6 text-foreground/75">
            You need an invitation code from ZIVA, a teacher or a learner already on ZEC. You get your ZEC ID as soon as you register.
          </p>
          <div className="mt-4 flex flex-col gap-3">
            <Link href="/zec/register" className={button}>
              Register with an invitation code
            </Link>
            <Link href="/zec/status" className="text-center text-sm font-semibold underline">
              Check my application status
            </Link>
          </div>
        </Card>
      </div>

      <p className="text-center text-sm">
        Are you a teacher?{" "}
        <Link href="/zec/teacher" className="font-semibold underline">
          Teacher contributors: sign in or apply
        </Link>
      </p>

      <Link
        href="/zec/verify"
        className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#d9a51f] bg-amber-50 p-4 text-amber-950 shadow-sm dark:bg-amber-950/20 dark:text-amber-100"
      >
        <span>
          <span className="block font-semibold">🏅 Check a ZEC certificate</span>
          <span className="block text-sm">Type the certificate number to see if it is genuine.</span>
        </span>
        <span aria-hidden="true">→</span>
      </Link>

      <Card title="How the examinations work">
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-6">
          <li>Each examination opens and closes at set times for your class. Start any time while it is open.</li>
          <li>Once you start, you get the full time allowed, even if you start just before it closes.</li>
          <li>The timer is kept by the server. Your answers are saved as you type.</li>
          <li>If your internet drops, the questions are hidden and the timer pauses (up to 10 minutes in total) until you reconnect.</li>
          <li>When time ends, your saved answers are submitted automatically. Each examination can be written once.</li>
          <li>Results are released for the whole class together, after checking.</li>
        </ol>
      </Card>

      <div className="grid gap-5 sm:grid-cols-2">
        <Card title="Examination categories">
          <ul className="space-y-2 text-sm">
            {CATEGORIES.map((c) => (
              <li key={c}>📝 {c}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-foreground/70">Subjects: English Language, Mathematics, Integrated Science, Social Studies, RME, Computing, Career Technology, and Creative Arts and Design.</p>
        </Card>
        <Card title="Benefits for learners">
          <ul className="space-y-2 text-sm leading-6">
            {BENEFITS.map((b) => (
              <li key={b}>✅ {b}</li>
            ))}
          </ul>
        </Card>
      </div>

      <InstallZec />

      <p className="text-center text-sm">
        <Link href="/admin/login" className="text-foreground/60 underline">
          Administrator login
        </Link>
      </p>
    </div>
  );
}
