import { bankSet, bankTeacher, examPaper, stampFor } from "@/server/zec/teacherBank";
import { questionPaperPdf } from "@/server/zec/paperPdf";
import { logActivity } from "@/server/zec/core";

// A ZEC-watermarked PDF for a teacher of the subject. Papers not yet written by learners are never given out.
export async function GET(req: Request) {
  const ctx = await bankTeacher();
  if (!ctx) return new Response("Not allowed", { status: 403 });
  const sp = new URL(req.url).searchParams;
  let paper: { title: string; subtitle: string; questions: Parameters<typeof questionPaperPdf>[0]["questions"] } | null = null;
  if (sp.get("kind") === "exam") {
    const p = await examPaper(sp.get("id") ?? "", ctx.subjects);
    if (!p) return new Response("Not found", { status: 404 });
    if (!p.written) return new Response("This paper has not been written by learners yet, so it cannot be downloaded.", { status: 403 });
    paper = p;
  } else if (sp.get("kind") === "bank") {
    const year = /^\d{4}$/.test(sp.get("year") ?? "") ? Number(sp.get("year")) : null;
    paper = await bankSet({ subjectId: sp.get("subject") ?? "", collection: sp.get("collection") === "official" ? "official" : "past", year, subjects: ctx.subjects });
    if (!paper) return new Response("Not found", { status: 404 });
  } else return new Response("Not found", { status: 404 });
  const pdf = await questionPaperPdf({ title: paper.title, subtitle: paper.subtitle, questions: paper.questions, stamp: stampFor(ctx.me) });
  await logActivity(null, "system", "teacher downloaded a ZEC paper", { teacher: ctx.me.teacher_no, title: paper.title });
  const name = `ZEC-${paper.title.replace(/[^A-Za-z0-9]+/g, "-").slice(0, 60)}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" },
  });
}
