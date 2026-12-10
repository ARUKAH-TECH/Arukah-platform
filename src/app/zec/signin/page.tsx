import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";

export const metadata: Metadata = {
  title: { absolute: "Sign in to ZEC · ZIVA EXAMINATION CONSULT" },
  description: "One place for learners, teachers and reviewers to sign in to ZIVA EXAMINATION CONSULT (ZEC), or to register.",
  alternates: { canonical: "/zec/signin" },
  robots: { index: true, follow: true },
};

// One link for everybody (zivarukah.com/zec/signin): each person picks who they are.
export const dynamic = "force-dynamic";

const doors = (code: string): [string, string, string, string, string, string][] => [
  // New learners register with this year's general code already filled in (the code changes each academic year).
  ["🎓", "I am a learner", "Write examinations, practise and see your results.", "/zec", "New learner? Register", code ? `/zec/register?code=${encodeURIComponent(code)}` : "/zec/register"],
  ["👩🏾‍🏫", "I am a teacher or reviewer", "Submit papers, review submissions and see your contribution.", "/zec/teacher", "New teacher? Apply", "/zec/teacher/apply"],
  ["🛡️", "ZEC Director / administrator", "Manage learners, teachers, examinations and finance.", "/admin/zec", "", ""],
];

export default async function SignInChooser() {
  const { data: general } = await db().from("zec_invite_codes").select("code").eq("kind", "general").is("revoked_at", null).maybeSingle();
  const DOORS = doors(general?.code ?? "");
  return (
    <div className="flex flex-col gap-5">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight">Sign in to ZEC</h1>
        <p className="mt-1 text-sm text-foreground/70">Choose who you are.</p>
      </div>
      <ul className="flex flex-col gap-3">
        {DOORS.map(([icon, title, note, href, extra, extraHref]) => (
          <li key={title} className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-zinc-900">
            <Link href={href} className="flex items-center gap-4">
              <span className="text-4xl" aria-hidden="true">
                {icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold">{title}</span>
                <span className="block text-sm text-foreground/70">{note}</span>
              </span>
              <span className="text-2xl text-[#0b3d91]" aria-hidden="true">
                →
              </span>
            </Link>
            {extra && (
              <Link href={extraHref} className="mt-2 inline-block text-sm font-semibold text-[#0b3d91] underline dark:text-white">
                {extra}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <p className="text-center text-sm">
        <Link href="/zec/policies" className="underline">
          ZEC policies and rules
        </Link>
      </p>
    </div>
  );
}
