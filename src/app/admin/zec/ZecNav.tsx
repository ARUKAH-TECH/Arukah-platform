import Link from "next/link";

export type ZecTab = "overview" | "applications" | "learners" | "requests" | "teachers" | "submissions" | "fees" | "comments" | "bank" | "exams" | "marking" | "monitor" | "settings";

export function ZecNav({ active }: { active: ZecTab }) {
  const items: { id: ZecTab; label: string; href: string }[] = [
    { id: "overview", label: "Overview & codes", href: "/admin/zec" },
    { id: "applications", label: "Applications", href: "/admin/zec/applications" },
    { id: "learners", label: "Learners", href: "/admin/zec/learners" },
    { id: "requests", label: "Requests", href: "/admin/zec/requests" },
    { id: "teachers", label: "Teachers", href: "/admin/zec/teachers" },
    { id: "submissions", label: "Teacher submissions", href: "/admin/zec/submissions" },
    { id: "fees", label: "Fees & money raised", href: "/admin/zec/fees" },
    { id: "comments", label: "Comments", href: "/admin/zec/comments" },
    { id: "bank", label: "Question bank", href: "/admin/zec/bank" },
    { id: "exams", label: "Examinations", href: "/admin/zec/exams" },
    { id: "marking", label: "Marking & results", href: "/admin/zec/marking" },
    { id: "monitor", label: "Live monitoring", href: "/admin/zec/monitor" },
    { id: "settings", label: "Subjects & grades", href: "/admin/zec/settings" },
  ];
  return (
    <nav className="mt-4 flex flex-wrap gap-2" aria-label="ZEC sections">
      {items.map((i) => (
        <Link
          key={i.id}
          href={i.href}
          className={`rounded-full px-4 py-1.5 text-sm font-medium ${i.id === active ? "bg-[#0b3d91] text-white" : "border border-black/15 dark:border-white/15"}`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export const box = "rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900";

export function when(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" });
}
