import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/features/portal/actions";

// Layout like a university students' portal (owner's example, 21 Dec 2026): a top bar with
// the logo and Logout, a menu down the left with only what ZIVA uses, and a formal panel
// on the right with the ZIVA heading and tables.

export type PortalView = "details" | "timetable" | "materials" | "results" | "reports" | "fees" | "notices" | "tasks";

export const VIEW_TITLES: Record<PortalView, string> = {
  details: "Student Information",
  timetable: "Lesson Days and Times",
  materials: "Materials Needed",
  results: "Statement of Results",
  reports: "Terminal Reports",
  fees: "Fees and Payments",
  notices: "Notices",
  tasks: "Online Tasks",
};

export function PortalShell({
  name,
  base,
  active,
  viewer,
  title,
  children,
}: {
  name: string;
  /** "/students/home" for a student, "/students/child/<id>" for a parent looking at a child, "/students/home" for the parent's list. */
  base: string;
  active: PortalView | "children" | null;
  viewer: "student" | "parent";
  title: string;
  children: ReactNode;
}) {
  const items: { key: PortalView | "children"; label: string; href: string }[] = [
    ...(viewer === "parent" ? [{ key: "children" as const, label: "My Children", href: "/students/home" }] : []),
    ...(viewer === "student" || base !== "/students/home"
      ? ([
          ["details", "Personal Details"],
          ["timetable", "Lesson Days"],
          ["materials", "Materials Needed"],
          ["results", "Statement of Results"],
          ["reports", "Terminal Reports"],
          ["fees", "Fees"],
          ["notices", "Notices"],
          ...(viewer === "student" ? [["tasks", "Online Tasks"]] : []),
        ] as [PortalView, string][]).map(([key, label]) => ({ key, label, href: `${base}?view=${key}` }))
      : []),
  ];

  return (
    <section className="px-2 py-4 sm:px-4 sm:py-6">
      <div className="mx-auto max-w-5xl rounded-lg bg-white shadow-[0_2px_12px_rgba(6,48,107,0.10)] ring-1 ring-[#e3ecf8]">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e3ecf8] px-3 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Image src="/branding/ziva/ziva-logo.jpg" alt="ZIVA logo" width={44} height={45} className="h-11 w-11 rounded-full object-cover" />
            <span className="text-lg font-bold text-[#06306b] sm:text-xl">Students&apos; Portal</span>
          </div>
          <div className="flex items-center gap-2 text-right">
            <span className="hidden h-8 w-8 items-center justify-center rounded-full bg-[#e3ecf8] text-sm text-[#0b4f9c] sm:flex" aria-hidden="true">
              👤
            </span>
            <div className="leading-tight">
              <p className="max-w-[9rem] truncate text-xs font-semibold uppercase text-[#06306b] sm:max-w-none">{name}</p>
              <form action={signOut}>
                <button className="text-xs font-semibold text-[#0b4f9c] hover:underline">Logout</button>
              </form>
            </div>
          </div>
        </div>

        <div className="flex">
          {/* Menu */}
          <nav aria-label="Portal menu" className="w-[34%] max-w-[210px] shrink-0 border-r border-[#e3ecf8] py-2">
            <ul>
              {items.map((it) => (
                <li key={it.key}>
                  <Link
                    href={it.href}
                    className={`block border-l-[3px] px-2.5 py-2.5 text-[12px] font-semibold leading-snug sm:px-4 sm:text-[13px] ${
                      active === it.key ? "border-[#d4a017] bg-[#f0f5fc] text-[#06306b]" : "border-transparent text-[#1f2937] hover:bg-[#f7faff]"
                    }`}
                  >
                    {it.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Panel */}
          <div className="min-w-0 flex-1 px-3 py-4 sm:px-6 sm:py-6">
            <div className="flex items-center gap-3 sm:gap-5">
              <Image src="/branding/ziva/ziva-logo.jpg" alt="" width={84} height={86} className="h-14 w-14 shrink-0 rounded-full object-cover sm:h-20 sm:w-20" />
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold uppercase leading-tight tracking-tight text-[#0b4f9c] sm:text-2xl">ZIVA Online &amp; Special Classes</p>
                <p className="mt-1 text-[11px] font-bold uppercase text-[#06306b] sm:text-sm">{title}</p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase text-[#06306b]/80 sm:text-xs">A branch of ZIVARUKAH Ventures</p>
              </div>
            </div>
            <div className="mb-4 mt-3 h-0.5 bg-[#d4a017]" />
            {children}
          </div>
        </div>
        <p className="border-t border-[#e3ecf8] px-4 py-2 text-right text-[10px] text-[#5a6b82]">©{new Date().getFullYear()} ZIVA Online &amp; Special Classes · Ghana</p>
      </div>
    </section>
  );
}

/** Two-column details table: LABEL | value (like NAME / REG. NUMBER / LEVEL). */
export function InfoTable({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <table className="w-full text-[12px] sm:text-sm">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b border-[#eef2f8]">
            <th className="w-[38%] py-2 pr-2 text-left align-top text-[11px] font-semibold uppercase text-[#06306b] sm:text-xs">{k}</th>
            <td className="py-2 align-top uppercase text-[#1f2937]">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A heading in the right-hand blue, like "COURSES REGISTERED FOR 2024/2025". */
export function PanelHeading({ children }: { children: ReactNode }) {
  return <p className="mb-2 mt-6 text-right text-[11px] font-bold uppercase text-[#06306b] sm:text-sm">{children}</p>;
}

/** Simple ruled table with gold-underlined column headings. */
export function DataTable({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px] sm:text-sm">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} className="border-b-2 border-[#d4a017] px-1.5 py-2 text-left text-[11px] font-bold uppercase text-[#06306b] sm:text-xs">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={head.length} className="px-1.5 py-4 text-[#5a6b82]">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={i} className="border-b border-[#eef2f8] align-top">
                {r.map((c, j) => (
                  <td key={j} className="px-1.5 py-2 text-[#1f2937]">
                    {c}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
