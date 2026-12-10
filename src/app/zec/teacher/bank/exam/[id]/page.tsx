import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { bankTeacher, examPaper } from "@/server/zec/teacherBank";
import { PaperView } from "@/features/zec/PaperView";

export const metadata: Metadata = { title: "ZEC paper" };
export const dynamic = "force-dynamic";

export default async function ExamPaperPage({ params }: PageProps<"/zec/teacher/bank/exam/[id]">) {
  const ctx = await bankTeacher();
  if (!ctx) redirect("/zec/teacher/home");
  const { id } = await params;
  const p = await examPaper(id, ctx.subjects);
  if (!p) notFound();
  return (
    <div className="flex flex-col gap-4">
      <PaperView
        title={p.title}
        subtitle={p.subtitle}
        instructions={p.instructions}
        questions={p.questions}
        locked={!p.written}
        teacherNo={ctx.me.teacher_no ?? "ZEC teacher"}
        download={p.written ? `/api/zec/teacher-paper?kind=exam&id=${id}` : null}
      />
      <Link href={`/zec/teacher/bank?tab=${p.written ? "mocks" : "unwritten"}`} className="text-center text-sm underline">
        Back to the question bank
      </Link>
    </div>
  );
}
