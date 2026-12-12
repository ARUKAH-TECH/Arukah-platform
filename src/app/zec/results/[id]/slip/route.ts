import { classAccess, noClass } from "@/server/zec/classView";
import { currentLearner, db } from "@/server/zec/core";
import { brandedPdf } from "@/server/zec/pdf";

// The learner's own result slip, only after the class results are released.
export async function GET(_request: Request, ctx: RouteContext<"/zec/results/[id]/slip">) {
  const { id } = await ctx.params;
  const me = await currentLearner();
  if (!me || !/^[0-9a-f-]{36}$/.test(id)) return new Response("Not allowed", { status: 403 });
  const s = db();
  const { data: exam } = await s
    .from("zec_exams")
    .select("title, opens_at, results_status, released_at, zec_subjects(name), zec_categories(name), zec_academic_years(label)")
    .eq("id", id)
    .maybeSingle();
  const { data: attempt } = await s.from("zec_attempts").select("id, submitted_at").eq("exam_id", id).eq("learner_id", me.id).eq("status", "submitted").maybeSingle();
  if (!exam || !attempt || exam.results_status !== "released") return new Response("Results are not released yet.", { status: 403 });
  const [{ data: result }, { data: qs }, { data: ans }] = await Promise.all([
    s.from("zec_results").select("total, max_total, pct, grade, position").eq("attempt_id", attempt.id).single(),
    s.from("zec_exam_questions").select("id, label, qtype, marks, is_drawing").eq("exam_id", id).order("sort"),
    s.from("zec_answers").select("question_id, auto_mark, admin_mark").eq("attempt_id", attempt.id),
  ]);
  const showClass = (await classAccess(me.class_id)).showClass;
  const { count } = await s.from("zec_results").select("attempt_id", { count: "exact", head: true }).eq("exam_id", id).eq("excluded", false);
  const markOf = new Map((ans ?? []).map((a) => [a.question_id, Number(a.admin_mark ?? a.auto_mark ?? 0)]));
  const rows = (qs ?? [])
    .filter((q) => q.qtype !== "heading")
    .map((q) => [q.label || "-", q.is_drawing ? "Drawing (not scored)" : String(markOf.get(q.id) ?? 0), q.is_drawing ? "-" : String(Number(q.marks))]);
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" });
  const pdf = await brandedPdf({
    title: "Examination result slip",
    subtitle: showClass ? exam.title : noClass(exam.title),
    facts: [
      ["ZEC ID (index)", me.ziva_id],
      ["School", me.school],
      ...(showClass ? [["Class", me.class_name] as [string, string]] : []),
      ["Academic year", (exam.zec_academic_years as unknown as { label: string }).label],
      ["Subject", (exam.zec_subjects as unknown as { name: string }).name],
      ["Category", (exam.zec_categories as unknown as { name: string }).name],
      ["Examination date", day(attempt.submitted_at!)],
      ["Total marks", `${Number(result!.total)} out of ${Number(result!.max_total)} (drawing questions excluded)`],
      ["Percentage", `${Number(result!.pct).toFixed(1)}%`],
      ["Grade", result!.grade || "-"],
      ["Class position", result!.position ? `${result!.position} of ${count ?? "-"}` : "not ranked"],
      ["Status", `Approved and released ${day(exam.released_at!)}`],
    ],
    tables: [{ heading: "Marks by question", table: { head: ["Question", "Marks obtained", "Maximum"], rows, widths: [160, 200, 155] } }],
    footer: `ZIVA EXAMINATION CONSULT · ${me.ziva_id}`,
  });
  return new Response(new Uint8Array(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="ZEC-result-${me.ziva_id.replace(/\//g, "-")}.pdf"`, "cache-control": "private, no-store" },
  });
}
