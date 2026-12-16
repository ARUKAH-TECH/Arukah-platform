import Link from "next/link";
import { ZecWatermark } from "@/features/zec/ZecWatermark";
import { GhanaClock } from "@/features/zec/GhanaClock";

export type ZecTab = "overview" | "applications" | "learners" | "requests" | "teachers" | "submissions" | "fees" | "appreciation" | "curriculum" | "practice" | "media" | "certificates" | "comments" | "announcements" | "bank" | "exams" | "marking" | "monitor" | "settings";

type Item = { id: ZecTab; label: string; href: string };

// Kept simple: four main buttons; everything else is in the "More" menu.
const MAIN: Item[] = [
  { id: "overview", label: "🏠 Overview", href: "/admin/zec" },
  { id: "submissions", label: "📥 Teacher submissions", href: "/admin/zec/submissions" },
  { id: "exams", label: "📝 Examinations", href: "/admin/zec/exams" },
  { id: "marking", label: "✅ Marking & results", href: "/admin/zec/marking" },
];
const MORE: Item[] = [
  { id: "learners", label: "🎓 Learners", href: "/admin/zec/learners" },
  { id: "teachers", label: "👩🏾‍🏫 Teachers", href: "/admin/zec/teachers" },
  { id: "bank", label: "📚 Question bank", href: "/admin/zec/bank" },
  { id: "media", label: "🖼️ Media library", href: "/admin/zec/media" },
  { id: "monitor", label: "📡 Live monitoring", href: "/admin/zec/monitor" },
  { id: "fees", label: "💰 Fees & money raised", href: "/admin/zec/fees" },
  { id: "appreciation", label: "💼 Finance & teacher appreciation", href: "/admin/zec/appreciation" },
  { id: "certificates", label: "🏅 Learner certificates", href: "/admin/zec/certificates" },
  { id: "curriculum", label: "🧭 Strands, topics & repeats", href: "/admin/zec/curriculum" },
  { id: "practice", label: "🏋🏾 Learner practice activity", href: "/admin/zec/practice" },
  { id: "comments", label: "💬 Comments", href: "/admin/zec/comments" },
  { id: "announcements", label: "📣 Announcements", href: "/admin/zec/announcements" },
  { id: "requests", label: "📨 Learner requests", href: "/admin/zec/requests" },
  { id: "settings", label: "⚙️ Subjects, grades & timing", href: "/admin/zec/settings" },
  { id: "applications", label: "🗂️ Old applications", href: "/admin/zec/applications" },
];

export function ZecNav({ active }: { active: ZecTab }) {
  const inMore = MORE.find((i) => i.id === active);
  return (
    <nav className="mt-4 flex flex-wrap items-center gap-2" aria-label="ZEC sections">
      <ZecWatermark />
      <GhanaClock className="w-full text-xs text-foreground/70" />
      {MAIN.map((i) => (
        <Link
          key={i.id}
          href={i.href}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${i.id === active ? "bg-[#0b3d91] text-white" : "border border-black/15 bg-white dark:border-white/15 dark:bg-zinc-900"}`}
        >
          {i.label}
        </Link>
      ))}
      <details className="relative">
        <summary
          className={`flex cursor-pointer list-none items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden ${inMore ? "bg-[#0b3d91] text-white" : "border border-black/15 bg-white dark:border-white/15 dark:bg-zinc-900"}`}
        >
          ☰ {inMore ? inMore.label : "More"} ▾
        </summary>
        <div className="absolute left-0 z-40 mt-2 w-64 rounded-2xl border border-black/10 bg-white p-2 shadow-xl dark:border-white/10 dark:bg-zinc-900">
          {MORE.map((i) => (
            <Link
              key={i.id}
              href={i.href}
              className={`block rounded-xl px-3 py-2.5 text-sm ${i.id === active ? "bg-[#0b3d91]/10 font-semibold" : "hover:bg-black/5 dark:hover:bg-white/10"}`}
            >
              {i.label}
            </Link>
          ))}
        </div>
      </details>
    </nav>
  );
}

export const box = "rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900";

export function when(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" });
}
