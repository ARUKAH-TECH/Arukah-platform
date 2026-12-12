"use client";

import { useActionState, useRef, useState } from "react";
import { postQuestion, questionImageTicket, type PostState } from "@/features/zec/fixActions";
import { preparePhoto, uploadSigned } from "@/features/zec/uploadFile";

const field = "w-full rounded-lg border border-black/20 px-3 py-2.5 text-base dark:border-white/20 dark:bg-zinc-900";
const lab = "flex flex-col gap-1 text-sm font-semibold";

export function PostQuestionForm({ subjects, classes }: { subjects: { id: string; name: string }[]; classes: { id: string; name: string }[] }) {
  const [state, action, busy] = useActionState<PostState, FormData>(async (prev, f) => {
    const r = await postQuestion(prev, f);
    if (r?.ok) {
      formRef.current?.reset();
      setImage("");
      setImgMsg("");
      setQtype("mcq");
    }
    return r;
  }, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [qtype, setQtype] = useState("mcq");
  const [image, setImage] = useState("");
  const [imgMsg, setImgMsg] = useState("");

  async function pick(picked: File | undefined) {
    if (!picked) return;
    setImgMsg("Preparing the picture…");
    const file = await preparePhoto(picked);
    if (typeof file === "string") return setImgMsg(file);
    setImgMsg("Uploading picture…");
    const t = await questionImageTicket(file.name);
    if ("error" in t) return setImgMsg(t.error);
    const err = await uploadSigned(t.path, t.token, file);
    if (err) return setImgMsg(err);
    setImage(t.path);
    setImgMsg(`✓ ${file.name} added`);
  }

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <label className={lab}>
          Subject
          <select name="subject" required className={field}>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className={lab}>
          Class
          <select name="class" required className={field}>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={lab}>
          Type
          <select name="qtype" value={qtype} onChange={(e) => setQtype(e.target.value)} className={field}>
            <option value="mcq">Multiple choice</option>
            <option value="tf">True / false</option>
            <option value="gap">Fill in the gap</option>
            <option value="short">Short answer</option>
            <option value="essay">Long answer / essay</option>
          </select>
        </label>
        <label className={lab}>
          Marks
          <input name="marks" type="number" min={1} max={100} step="0.5" defaultValue={1} className={field} />
        </label>
      </div>
      <label className={lab}>
        Topic (optional)
        <input name="topic" maxLength={200} className={field} placeholder="e.g. Photosynthesis" />
      </label>
      <label className={lab}>
        Question
        <textarea name="prompt" required rows={4} className={field} placeholder="Type the question exactly as learners should see it." />
      </label>
      <label className={lab}>
        Picture (optional: diagram, map, figure)
        <input type="file" accept="image/*" onChange={(e) => void pick(e.target.files?.[0])} className={field} />
        <input type="hidden" name="image" value={image} />
        {imgMsg && <span className="text-xs font-normal">{imgMsg}</span>}
      </label>
      {qtype === "mcq" && (
        <>
          <label className={lab}>
            Options (one per line)
            <textarea name="options" rows={4} className={field} placeholder={"Red\nBlue\nGreen\nYellow"} />
          </label>
          <label className={lab}>
            Correct option
            <select name="correct" className={field}>
              {["A", "B", "C", "D", "E", "F"].map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {qtype === "tf" && (
        <label className={lab}>
          Correct answer
          <select name="tf" className={field}>
            <option value="true">True</option>
            <option value="false">False</option>
          </select>
        </label>
      )}
      <label className={lab}>
        {qtype === "gap" || qtype === "short" ? "Answer (several accepted answers: separate with /)" : qtype === "essay" ? "Marking points" : "Explanation or marking points (optional)"}
        <textarea name="scheme" rows={qtype === "essay" ? 5 : 2} className={field} />
      </label>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
      {state?.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm font-semibold text-green-800">{state.ok}</p>}
      <button disabled={busy} className="self-start rounded-full bg-[#0b3d91] px-6 py-3 font-semibold text-white disabled:opacity-50">
        {busy ? "Posting…" : "Post to the question bank"}
      </button>
    </form>
  );
}
