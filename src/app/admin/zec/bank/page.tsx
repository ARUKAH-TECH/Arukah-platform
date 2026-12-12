import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { archiveQuestion } from "@/features/zec/bankActions";
import { QuestionEditor, type EditableQuestion } from "@/features/zec/QuestionEditor";
import { QuestionPictures } from "@/features/zec/MediaForms";
import { ZecNav, box } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC question bank" };
export const dynamic = "force-dynamic";

const TYPE: Record<string, string> = { mcq: "Multiple choice", tf: "True/false", gap: "Gap", short: "Short", essay: "Essay", practical: "Practical", heading: "Main question" };

export default async function ZecBank({ searchParams }: PageProps<"/admin/zec/bank">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const s = db();
  const [{ data: classes }, { data: subjects }] = await Promise.all([
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_subjects").select("id, name").neq("status", "archived").order("name"),
  ]);
  const classId = String(sp.class ?? classes?.[0]?.id ?? "");
  const subjectId = String(sp.subject ?? subjects?.[0]?.id ?? "");
  const editId = String(sp.edit ?? "");
  const showArchived = sp.archived === "1";
  let query = s
    .from("zec_questions")
    .select("id, class_id, subject_id, strand, sub_strand, topic, qtype, parent_id, label, sort, prompt, options, answer, marks, is_drawing, image_path, marking_points, model_answer, explanation, is_archived, collection, difficulty, source, paper_section, exam_year, year_verified, review_status, posted_by, zec_teachers(full_name, teacher_no)")
    .eq("class_id", classId)
    .eq("subject_id", subjectId)
    .order("sort")
    .limit(1000);
  if (!showArchived) query = query.eq("is_archived", false);
  // Questions teachers posted straight to the bank, still waiting for a check.
  const onlyTeachers = sp.teachers === "1";
  if (onlyTeachers) query = query.not("posted_by", "is", null).eq("review_status", "draft");
  const { count: teacherWaiting } = await s.from("zec_questions").select("id", { count: "exact", head: true }).not("posted_by", "is", null).eq("review_status", "draft").eq("is_archived", false);
  const [{ data }, { data: topics }] = await Promise.all([
    classId && subjectId ? query : Promise.resolve({ data: [] as never[] }),
    s.from("zec_curriculum").select("strand, sub_strand, topic").eq("subject_id", subjectId || "00000000-0000-0000-0000-000000000000").eq("is_active", true).order("sort"),
  ]);
  const rows = (data ?? []) as (EditableQuestion & { id: string; is_archived: boolean })[];
  const editing = rows.find((r) => r.id === editId);
  // Pictures from the media library for the question being edited.
  const [{ data: att }, { data: lib }] = editing
    ? await Promise.all([
        s.from("zec_question_media").select("media_id, caption, option_index, zec_media(title, status, storage_path)").eq("question_id", editing.id).order("sort"),
        s.from("zec_media").select("id, title, status, storage_path").neq("status", "rejected").or(`subject_id.eq.${/^[0-9a-f-]{36}$/.test(subjectId) ? subjectId : "00000000-0000-0000-0000-000000000000"},subject_id.is.null`).order("created_at", { ascending: false }).limit(200),
      ])
    : [{ data: [] }, { data: [] }];
  const sign = async (p: string) => (await s.storage.from("zec-files").createSignedUrl(p, 3600)).data?.signedUrl ?? null;
  const pictures = await Promise.all(
    ((att ?? []) as unknown as { media_id: string; caption: string; option_index: number | null; zec_media: { title: string; status: string; storage_path: string } }[]).map(async (a) => ({
      media_id: a.media_id,
      caption: a.caption,
      option_index: a.option_index,
      title: a.zec_media.title,
      status: a.zec_media.status,
      url: await sign(a.zec_media.storage_path),
    })),
  );
  const library = ((lib ?? []) as { id: string; title: string; status: string }[]).map((m) => ({ id: m.id, title: m.title, status: m.status, url: null }));
  const blank: EditableQuestion = {
    class_id: classId,
    subject_id: subjectId,
    strand: "",
    sub_strand: "",
    topic: "",
    qtype: "mcq",
    parent_id: null,
    label: "",
    sort: (rows.at(-1)?.sort ?? 0) + 1,
    prompt: "",
    options: [],
    answer: null,
    marks: 1,
    is_drawing: false,
    image_path: null,
    marking_points: "",
    model_answer: "",
    explanation: "",
  };
  const parents = rows.filter((r) => r.qtype === "heading" || !r.parent_id).map((r) => ({ id: r.id, label: r.label, prompt: r.prompt }));
  const depth = (r: { parent_id: string | null }) => {
    let d = 0;
    let p = r.parent_id;
    while (p && d < 3) {
      d += 1;
      p = rows.find((x) => x.id === p)?.parent_id ?? null;
    }
    return d;
  };
  const base = `/admin/zec/bank?class=${classId}&subject=${subjectId}`;

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📝 ZEC question bank</h1>
      <ZecNav active="bank" />
      <form className="mt-4 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          Class
          <select name="class" defaultValue={classId} className={fieldClasses}>
            {(classes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Subject
          <select name="subject" defaultValue={subjectId} className={fieldClasses}>
            {(subjects ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button className={secondaryButtonClasses}>Show</button>
        <Link href="/admin/zec/bank/import" className={primaryButtonClasses}>
          📄 Import a PDF paper or marking scheme
        </Link>
      </form>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">{editing ? `Edit question ${editing.label}` : "Add a question"}</h2>
        <div className="mt-3">
          <QuestionEditor key={editing?.id ?? "new"} q={editing ?? blank} classes={classes ?? []} subjects={subjects ?? []} parents={parents.filter((p) => p.id !== editing?.id)} topics={topics ?? []} />
          {editing && (
            <div className="mt-4 border-t border-black/10 pt-3 dark:border-white/10">
              <p className="text-sm font-semibold">More pictures for this question</p>
              <QuestionPictures questionId={editing.id!} attached={pictures} library={library} />
            </div>
          )}
        </div>
        {editing && (
          <Link href={base} className="mt-3 inline-block text-sm underline">
            Cancel editing
          </Link>
        )}
      </section>

      {(teacherWaiting ?? 0) > 0 && (
        <p className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
          ✍️ <strong>{teacherWaiting}</strong> question(s) posted by teachers are waiting for your check (all classes and subjects).{" "}
          <Link href={`${base}${onlyTeachers ? "" : "&teachers=1"}`} className="font-semibold underline">
            {onlyTeachers ? "Show all questions" : "Show only these for this class and subject"}
          </Link>
          . To use one: open it, set it to Approved, or tick it on an examination&apos;s question list.
        </p>
      )}
      <div className="mt-6 flex items-center justify-between">
        <h2 className="font-semibold">{rows.length} questions</h2>
        <Link href={`${base}${showArchived ? "" : "&archived=1"}`} className="text-sm underline">
          {showArchived ? "Hide archived" : "Show archived"}
        </Link>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((r) => {
          const missingAnswer = (["mcq", "tf"].includes(r.qtype) && !r.answer) || (["short", "gap", "essay", "practical"].includes(r.qtype) && !r.marking_points && !r.answer && !r.is_drawing);
          return (
            <li key={r.id} className={`${box} ${r.is_archived ? "opacity-50" : ""}`} style={{ marginLeft: depth(r) * 16 }}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sm">
                  <span className="font-mono font-semibold">{r.label || "—"}</span> · {TYPE[r.qtype]}
                  {r.qtype !== "heading" && ` · ${Number(r.marks)} mark${Number(r.marks) === 1 ? "" : "s"}`}
                  {r.is_drawing && " · ✏️ drawing, not scored"}
                  {r.image_path && " · 🖼️"}
                  {(r as unknown as { zec_teachers: { full_name: string; teacher_no: string | null } | null }).zec_teachers && (
                    <span className="ml-1 rounded-full bg-sky-100 px-2 text-xs text-sky-900">
                      ✍️ {(r as unknown as { zec_teachers: { full_name: string; teacher_no: string | null } }).zec_teachers.full_name}
                      {r.review_status === "draft" ? " · waiting" : ""}
                    </span>
                  )}
                  {missingAnswer && <span className="ml-1 rounded-full bg-amber-100 px-2 text-xs text-amber-900">no answer yet</span>}
                </p>
                <span className="flex gap-2 text-sm">
                  <Link href={`${base}&edit=${r.id}`} className="underline">
                    Edit
                  </Link>
                  <form action={archiveQuestion}>
                    <input type="hidden" name="id" value={r.id} />
                    {r.is_archived && <input type="hidden" name="undo" value="1" />}
                    <button className="underline">{r.is_archived ? "Restore" : "Archive"}</button>
                  </form>
                </span>
              </div>
              <p className="mt-1 whitespace-pre-line text-sm">{r.prompt}</p>
              {r.qtype === "mcq" && (
                <ol className="mt-1 list-[upper-alpha] pl-6 text-sm">
                  {r.options.map((o, i) => (
                    <li key={i} className={r.answer?.correct === i ? "font-semibold text-green-800" : ""}>
                      {o}
                    </li>
                  ))}
                </ol>
              )}
            </li>
          );
        })}
      </ul>
    </AdminShell>
  );
}
