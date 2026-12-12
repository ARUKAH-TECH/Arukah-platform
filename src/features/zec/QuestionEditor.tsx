"use client";

import { preparePhoto, uploadSigned } from "@/features/zec/uploadFile";
import { useActionState, useState } from "react";
import { saveQuestion, setQuestionImage, uploadTicket } from "@/features/zec/bankActions";
import { fieldClasses, primaryButtonClasses } from "@/features/admin/ui";

export type EditableQuestion = {
  id?: string;
  class_id: string;
  subject_id: string;
  strand: string;
  sub_strand: string;
  topic: string;
  qtype: string;
  parent_id: string | null;
  label: string;
  sort: number;
  prompt: string;
  options: string[];
  answer: { correct?: number | boolean; accepted?: string[] } | null;
  marks: number;
  is_drawing: boolean;
  image_path: string | null;
  marking_points: string;
  model_answer: string;
  explanation: string;
  collection?: string;
  difficulty?: string | null;
  source?: string;
  paper_section?: string;
  exam_year?: number | null;
  year_verified?: boolean;
  review_status?: string;
};

const TYPES: [string, string][] = [
  ["mcq", "Multiple choice"],
  ["tf", "True or false"],
  ["gap", "Fill in the gap"],
  ["short", "Short answer"],
  ["essay", "Essay / theory"],
  ["practical", "Practical / project record"],
  ["heading", "Main question with parts (no answer)"],
];

export function QuestionEditor({
  q,
  classes,
  subjects,
  parents,
  topics = [],
}: {
  q: EditableQuestion;
  classes: { id: string; name: string }[];
  subjects: { id: string; name: string }[];
  parents: { id: string; label: string; prompt: string }[];
  topics?: { strand: string; sub_strand: string; topic: string }[];
}) {
  const [state, action, busy] = useActionState(saveQuestion, undefined);
  const [qtype, setQtype] = useState(q.qtype);
  const [img, setImg] = useState(q.image_path);
  const [imgMsg, setImgMsg] = useState("");
  const correct =
    q.answer && typeof q.answer.correct === "number" ? String.fromCharCode(65 + q.answer.correct) : q.answer && typeof q.answer.correct === "boolean" ? String(q.answer.correct) : "";

  async function onImage(picked: File | undefined) {
    if (!picked || !q.id) return;
    setImgMsg("Preparing the picture…");
    const file = await preparePhoto(picked);
    if (typeof file === "string") return setImgMsg(file);
    setImgMsg("Uploading…");
    const t = await uploadTicket("image", file.name);
    if ("error" in t) return setImgMsg(t.error);
    const error = await uploadSigned(t.path, t.token, file);
    if (error) return setImgMsg(error);
    await setQuestionImage(q.id, t.path);
    setImg(t.path);
    setImgMsg("Picture attached.");
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      {q.id && <input type="hidden" name="id" value={q.id} />}
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-sm">
          Class
          <select name="class" defaultValue={q.class_id} className={fieldClasses}>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Subject
          <select name="subject" defaultValue={q.subject_id} className={fieldClasses}>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Type
          <select name="qtype" value={qtype} onChange={(e) => setQtype(e.target.value)} className={fieldClasses}>
            {TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Strand
          <input name="strand" defaultValue={q.strand} list="zec-strands" className={fieldClasses} />
        </label>
        <label className="text-sm">
          Sub-strand
          <input name="sub_strand" defaultValue={q.sub_strand} list="zec-substrands" className={fieldClasses} />
        </label>
        <label className="text-sm">
          Topic
          <input name="topic" defaultValue={q.topic} list="zec-topics" className={fieldClasses} />
        </label>
        <datalist id="zec-strands">
          {[...new Set(topics.map((t) => t.strand))].map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
        <datalist id="zec-substrands">
          {[...new Set(topics.map((t) => t.sub_strand).filter(Boolean))].map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
        <datalist id="zec-topics">
          {[...new Set(topics.map((t) => t.topic).filter(Boolean))].map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
        <label className="text-sm">
          Collection
          <select name="collection" defaultValue={q.collection ?? "official"} className={fieldClasses}>
            <option value="official">Official ZEC question</option>
            <option value="past">Past examination question</option>
            <option value="ai">AI-generated practice (unverified)</option>
          </select>
        </label>
        <label className="text-sm">
          Difficulty
          <select name="difficulty" defaultValue={q.difficulty ?? ""} className={fieldClasses}>
            <option value="">Not set</option>
            <option value="easy">Easy</option>
            <option value="intermediate">Intermediate</option>
            <option value="difficult">Difficult</option>
          </select>
        </label>
        <label className="text-sm">
          Status
          <select name="review_status" defaultValue={q.review_status ?? "approved"} className={fieldClasses}>
            <option value="approved">Approved (learners may practise it)</option>
            <option value="draft">Draft (hidden from learners)</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
        </label>
        <label className="text-sm">
          Source (e.g. BECE, ZEC mock)
          <input name="source" defaultValue={q.source ?? ""} maxLength={80} className={fieldClasses} />
        </label>
        <label className="text-sm">
          Examination year
          <input name="exam_year" type="number" min={1990} max={2100} defaultValue={q.exam_year ?? ""} className={fieldClasses} />
        </label>
        <label className="text-sm">
          Paper / section
          <input name="paper_section" defaultValue={q.paper_section ?? ""} maxLength={60} placeholder="Paper 1, Section A" className={fieldClasses} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="year_verified" defaultChecked={Boolean(q.year_verified)} className="h-5 w-5" /> Year and source checked against the real paper
          (only then is the year shown to learners)
        </label>
        <label className="text-sm">
          Number (as on the paper)
          <input name="label" defaultValue={q.label} placeholder="1(a)(i)" className={fieldClasses} />
        </label>
        <label className="text-sm">
          Part of
          <select name="parent" defaultValue={q.parent_id ?? ""} className={fieldClasses}>
            <option value="">— none (main question) —</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} {p.prompt.slice(0, 40)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Order
          <input name="sort" type="number" defaultValue={q.sort} className={fieldClasses} />
        </label>
      </div>
      <label className="text-sm">
        Question
        <textarea name="prompt" defaultValue={q.prompt} rows={4} required className={fieldClasses} />
      </label>
      {qtype === "mcq" && (
        <div className="grid gap-2 sm:grid-cols-[1fr_8rem]">
          <label className="text-sm">
            Options (one per line, A first)
            <textarea name="options" defaultValue={q.options.join("\n")} rows={4} className={fieldClasses} />
          </label>
          <label className="text-sm">
            Correct letter
            <input name="correct" defaultValue={correct} maxLength={1} className={`${fieldClasses} uppercase`} />
          </label>
        </div>
      )}
      {qtype === "tf" && (
        <label className="text-sm">
          Correct answer
          <select name="correct" defaultValue={correct} className={fieldClasses}>
            <option value="">— not set —</option>
            <option value="true">True</option>
            <option value="false">False</option>
          </select>
        </label>
      )}
      {(qtype === "gap" || qtype === "short") && (
        <label className="text-sm">
          Accepted answers (one per line; marked automatically when matched, otherwise sent to you for review)
          <textarea name="accepted" defaultValue={(q.answer?.accepted ?? []).join("\n")} rows={3} className={fieldClasses} />
        </label>
      )}
      {qtype !== "heading" && (
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm">
            Marks
            <input name="marks" type="number" min={0} max={100} step={0.5} defaultValue={q.marks} className={`${fieldClasses} w-28`} />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="is_drawing" defaultChecked={q.is_drawing} className="h-5 w-5" />
            Drawing question — exclude from score
          </label>
        </div>
      )}
      <label className="text-sm">
        Marking points (from the marking scheme)
        <textarea name="marking_points" defaultValue={q.marking_points} rows={3} className={fieldClasses} />
      </label>
      <label className="text-sm">
        Model answer
        <textarea name="model_answer" defaultValue={q.model_answer} rows={2} className={fieldClasses} />
      </label>
      <label className="text-sm">
        Explanation for learners (shown after results)
        <textarea name="explanation" defaultValue={q.explanation} rows={2} className={fieldClasses} />
      </label>
      {q.id && (
        <div className="text-sm">
          {img ? "🖼️ This question has a picture. " : "No picture. "}
          <label className="cursor-pointer font-semibold underline">
            {img ? "Replace picture" : "Add a picture or diagram"}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => void onImage(e.target.files?.[0])} />
          </label>
          {img && (
            <button
              type="button"
              className="ml-3 underline"
              onClick={async () => {
                await setQuestionImage(q.id!, null);
                setImg(null);
              }}
            >
              Remove picture
            </button>
          )}
          {imgMsg && <span className="ml-2 text-foreground/60">{imgMsg}</span>}
        </div>
      )}
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="text-sm font-semibold text-green-800">{state.ok}</p>}
      <button disabled={busy} className={primaryButtonClasses}>
        {q.id ? "Save changes" : "Add question"}
      </button>
    </form>
  );
}
