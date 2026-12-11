"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// On every learner page (not teachers, not the exam room): ZEC awards certificates for consistency.
const LEARNER_PAGES = ["/zec/home", "/zec/learn", "/zec/results"];

export function AwardNote() {
  const path = usePathname() ?? "";
  if (!LEARNER_PAGES.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  return (
    <div className="relative z-10 mx-auto w-full max-w-3xl px-4 pt-4">
      <p className="rounded-2xl border border-[#d9a51f] bg-gradient-to-r from-amber-50 to-yellow-50 px-4 py-3 text-sm leading-6 text-amber-950 shadow-sm dark:from-amber-950/30 dark:to-amber-900/20 dark:text-amber-100">
        🏅 <strong>ZEC awards consistency, not just top marks.</strong> Every 3 months, learners who write most of their class&apos;s ZEC examinations and
        practise regularly receive a <strong>Certificate of Consistency</strong>: 🥉 Bronze (80% of exams, practice in 8 weeks), 🥈 Silver (85%, 9 weeks) or 🥇
        Gold (90%, 10 weeks).{" "}
        <Link href="/zec/home?tab=results#certificates" className="font-semibold underline">
          My certificates
        </Link>
      </p>
    </div>
  );
}
