import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { brandedPdf } from "@/server/zec/pdf";
import { xlsx } from "@/server/zec/xlsx";

// Admin reports as PDF or Excel:
//   type=class&exam=…        examination results and ranking
//   type=questions&exam=…    question-by-question analysis
//   type=participation&exam=… who wrote, was absent, page exits
//   type=learner&learner=…   one learner's history
//   type=subjects            subject performance across released results
//   type=year&year=…         academic-year summary by examination
//   type=learners            every registered learner (no passwords: they are never stored readably)

const UUID = /^[0-9a-f-]{36}$/;
type Table = { title: string; subtitle: string; head: string[]; rows: (string | number)[][]; widths: number[] };

async function examInfo(examId: string) {
  const { data } = await db().from("zec_exams").select("title, zec_classes(name), zec_subjects(name)").eq("id", examId).single();
  const e = data as unknown as { title: string; zec_classes: { name: string }; zec_subjects: { name: string } } | null;
  return e ? `${e.title} · ${e.zec_classes.name} · ${e.zec_subjects.name}` : "Examination";
}

async function build(sp: URLSearchParams): Promise<Table | null> {
  const s = db();
  const type = sp.get("type");
  const exam = sp.get("exam") ?? "";
  if (type === "class" && UUID.test(exam)) {
    const { data } = await s.from("zec_results").select("position, total, max_total, pct, grade, zec_attempts(zec_learners(ziva_id, school))").eq("exam_id", exam).eq("excluded", false).order("position");
    const rows = ((data ?? []) as unknown as { position: number; total: number; max_total: number; pct: number; grade: string; zec_attempts: { zec_learners: { ziva_id: string; school: string } | null } }[]).map(
      (r) => [r.position, r.zec_attempts.zec_learners?.ziva_id ?? "(deleted)", r.zec_attempts.zec_learners?.school ?? "", Number(r.total), Number(r.max_total), Number(r.pct), r.grade || "-"],
    );
    return { title: "Examination results and ranking", subtitle: await examInfo(exam), head: ["Position", "ZEC ID", "School", "Total", "Out of", "%", "Grade"], rows, widths: [55, 85, 165, 50, 50, 50, 60] };
  }
  if (type === "questions" && UUID.test(exam)) {
    const [{ data: qs }, { data: attempts }] = await Promise.all([
      s.from("zec_exam_questions").select("id, label, qtype, marks, is_drawing").eq("exam_id", exam).order("sort"),
      s.from("zec_attempts").select("id").eq("exam_id", exam).eq("status", "submitted"),
    ]);
    const ids = (attempts ?? []).map((a) => a.id);
    const { data: ans } = ids.length ? await s.from("zec_answers").select("question_id, auto_mark, admin_mark, answer_text, choice").in("attempt_id", ids) : { data: [] };
    const rows = (qs ?? [])
      .filter((q) => q.qtype !== "heading" && !q.is_drawing)
      .map((q) => {
        const a = (ans ?? []).filter((x) => x.question_id === q.id);
        const marks = a.map((x) => Number(x.admin_mark ?? x.auto_mark ?? 0));
        const avg = marks.length ? marks.reduce((p, c) => p + c, 0) / marks.length : 0;
        const full = marks.filter((m) => m >= Number(q.marks)).length;
        const blank = ids.length - a.filter((x) => x.choice || x.answer_text.trim()).length;
        return [q.label || "-", Number(q.marks), Math.round(avg * 10) / 10, Number(q.marks) ? Math.round((avg / Number(q.marks)) * 100) : 0, full, blank];
      });
    return { title: "Question-by-question analysis", subtitle: `${await examInfo(exam)} · ${ids.length} learners`, head: ["Question", "Marks", "Average", "Average %", "Full marks", "Not answered"], rows, widths: [80, 60, 75, 80, 110, 110] };
  }
  if (type === "participation" && UUID.test(exam)) {
    const { data } = await s
      .from("zec_attempts")
      .select("status, started_at, submitted_at, submit_kind, exits, returns, disconnects, zec_learners(ziva_id)")
      .eq("exam_id", exam)
      .order("started_at");
    const t = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" }) : "-");
    const rows = ((data ?? []) as unknown as { status: string; started_at: string | null; submitted_at: string | null; submit_kind: string | null; exits: number; returns: number; disconnects: number; zec_learners: { ziva_id: string } | null }[]).map((r) => [
      r.zec_learners?.ziva_id ?? "(deleted)",
      r.status === "submitted" ? `submitted (${r.submit_kind === "auto" ? "time up" : "learner"})` : r.status,
      t(r.started_at),
      t(r.submitted_at),
      r.exits,
      r.returns,
      r.disconnects,
    ]);
    return { title: "Examination participation", subtitle: await examInfo(exam), head: ["ZEC ID", "Status", "Started", "Submitted", "Left page", "Returned", "Disconnections"], rows, widths: [80, 120, 75, 75, 55, 55, 55] };
  }
  if (type === "learner") {
    const learner = sp.get("learner") ?? "";
    if (!UUID.test(learner)) return null;
    const { data: l } = await s.from("zec_learners").select("ziva_id, school, zec_classes(name)").eq("id", learner).single();
    const { data } = await s
      .from("zec_attempts")
      .select("status, submitted_at, zec_exams(title, opens_at, results_status, zec_subjects(name)), zec_results(total, max_total, pct, grade, position)")
      .eq("learner_id", learner)
      .order("created_at");
    const rows = ((data ?? []) as unknown as { status: string; zec_exams: { title: string; opens_at: string; results_status: string; zec_subjects: { name: string } }; zec_results: { total: number; max_total: number; pct: number; grade: string; position: number } | null }[]).map((r) => {
      const res = r.zec_results;
      return [r.zec_exams.title, r.zec_exams.zec_subjects.name, r.status, res ? `${Number(res.total)}/${Number(res.max_total)}` : "-", res ? Number(res.pct) : "-", res?.grade || "-", res?.position ?? "-"];
    });
    const who = l as unknown as { ziva_id: string; school: string; zec_classes: { name: string } } | null;
    return { title: "Learner report", subtitle: who ? `${who.ziva_id} · ${who.school} · ${who.zec_classes.name}` : "", head: ["Examination", "Subject", "Status", "Marks", "%", "Grade", "Position"], rows, widths: [150, 110, 65, 55, 45, 40, 50] };
  }
  if (type === "learners") {
    const { data } = await s
      .from("zec_learners")
      .select("ziva_id, full_name, application_no, school, school_location, status, created_at, last_login_at, fee_exempt, bece_free, paid_until, recovery_hash, zec_classes(name)")
      .eq("is_monitor", false)
      .not("ziva_id", "is", null)
      .order("ziva_id");
    const t = (iso: string | null) =>
      iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Accra" }) : "never";
    const rows = ((data ?? []) as unknown as { ziva_id: string; full_name: string; application_no: string; school: string; school_location: string; status: string; created_at: string; last_login_at: string | null; fee_exempt: boolean; bece_free: boolean; paid_until: string | null; recovery_hash: string | null; zec_classes: { name: string } | null }[]).map((r) => [
      r.ziva_id,
      r.full_name || "(not added)",
      r.application_no,
      r.school + (r.school_location ? ` (${r.school_location})` : ""),
      r.zec_classes?.name ?? "",
      r.status === "approved" ? "active" : r.status,
      t(r.created_at),
      t(r.last_login_at),
      r.fee_exempt ? "marked free" : r.bece_free ? "BECE free group" : r.paid_until && Date.parse(r.paid_until) > Date.now() ? "paid" : "free until 1 June 2027",
      r.recovery_hash ? "yes" : "no",
    ]);
    return {
      title: "Registered learners",
      subtitle: `${rows.length} learners · passwords are never stored readably: use Reset password in Admin > ZEC learners`,
      head: ["ZEC ID", "Name (private)", "Application no.", "School", "Class", "Status", "Registered", "Last sign-in", "Fee", "Recovery code"],
      rows,
      widths: [62, 85, 50, 90, 42, 35, 55, 55, 50, 35],
    };
  }
  if (type === "subjects") {
    const { data } = await s.from("zec_results").select("pct, zec_exams!inner(results_status, zec_subjects(name), zec_classes(name))").eq("zec_exams.results_status", "released");
    const groups = new Map<string, number[]>();
    for (const r of (data ?? []) as unknown as { pct: number; zec_exams: { zec_subjects: { name: string }; zec_classes: { name: string } } }[]) {
      const k = `${r.zec_exams.zec_subjects.name}|${r.zec_exams.zec_classes.name}`;
      groups.set(k, [...(groups.get(k) ?? []), Number(r.pct)]);
    }
    const rows = [...groups.entries()].map(([k, v]) => {
      const [subject, cls] = k.split("|");
      return [subject, cls, v.length, Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10, Math.max(...v), v.filter((x) => x >= 50).length];
    });
    return { title: "Subject performance (released results)", subtitle: "Pass = 50% and above", head: ["Subject", "Class", "Results", "Average %", "Highest %", "50% and above"], rows, widths: [140, 80, 60, 75, 75, 85] };
  }
  if (type === "year") {
    const year = sp.get("year") ?? "";
    if (!UUID.test(year)) return null;
    const { data: y } = await s.from("zec_academic_years").select("label").eq("id", year).single();
    const { data } = await s
      .from("zec_exams")
      .select("title, status, results_status, zec_classes(name), zec_subjects(name), zec_attempts(status), zec_results(pct)")
      .eq("academic_year_id", year)
      .order("opens_at");
    const rows = ((data ?? []) as unknown as { title: string; status: string; results_status: string; zec_classes: { name: string }; zec_subjects: { name: string }; zec_attempts: { status: string }[]; zec_results: { pct: number }[] }[]).map((e) => {
      const pcts = e.zec_results.map((r) => Number(r.pct));
      return [
        e.title,
        e.zec_classes.name,
        e.zec_subjects.name,
        e.zec_attempts.filter((a) => a.status === "submitted").length,
        e.zec_attempts.filter((a) => a.status === "absent").length,
        pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : "-",
        e.status === "cancelled" ? "cancelled" : e.results_status,
      ];
    });
    return { title: "Academic-year summary", subtitle: y?.label ?? "", head: ["Examination", "Class", "Subject", "Wrote", "Absent", "Average %", "Results"], rows, widths: [140, 60, 105, 45, 45, 60, 60] };
  }
  return null;
}

export async function GET(request: Request) {
  await requireAdmin();
  const sp = new URL(request.url).searchParams;
  const t = await build(sp);
  if (!t) return new Response("Unknown report.", { status: 400 });
  const name = `ZEC-${t.title.replace(/[^A-Za-z0-9]+/g, "-")}-${new Date().toISOString().slice(0, 10)}`;
  if (sp.get("format") === "pdf") {
    const pdf = await brandedPdf({ title: t.title, subtitle: t.subtitle, tables: [{ table: { head: t.head, rows: t.rows, widths: t.widths } }] });
    return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${name}.pdf"`, "cache-control": "private, no-store" } });
  }
  const file = xlsx(t.title, t.head, t.rows);
  return new Response(file, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${name}.xlsx"`,
      "cache-control": "private, no-store",
    },
  });
}
