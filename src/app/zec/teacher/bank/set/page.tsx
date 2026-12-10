import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { bankSet, bankTeacher } from "@/server/zec/teacherBank";
import { PaperView } from "@/features/zec/PaperView";

export const metadata: Metadata = { title: "ZEC questions" };
export const dynamic = "force-dynamic";

export default async function BankSetPage({ searchParams }: PageProps<"/zec/teacher/bank/set">) {
  const ctx = await bankTeacher();
  if (!ctx) redirect("/zec/teacher/home");
  const sp = await searchParams;
  const subject = String(sp.subject ?? "");
  const collection = sp.collection === "official" ? "official" : "past";
  const year = /^\d{4}$/.test(String(sp.year ?? "")) ? Number(sp.year) : null;
  const set = await bankSet({ subjectId: subject, collection, year, subjects: ctx.subjects });
  if (!set) notFound();
  const q = new URLSearchParams({ kind: "bank", subject, collection, ...(year ? { year: String(year) } : {}) });
  return (
    <div className="flex flex-col gap-4">
      <PaperView title={set.title} subtitle={set.subtitle} instructions="" questions={set.questions} locked={false} teacherNo={ctx.me.teacher_no ?? "ZEC teacher"} download={`/api/zec/teacher-paper?${q}`} />
      <Link href={`/zec/teacher/bank?tab=${collection === "past" ? "past" : "approved"}`} className="text-center text-sm underline">
        Back to the question bank
      </Link>
    </div>
  );
}
