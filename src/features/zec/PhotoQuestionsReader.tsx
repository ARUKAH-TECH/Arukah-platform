"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadTicket } from "@/features/zec/bankActions";
import { readQuestionPhoto, savePhotoQuestions, type PhotoQuestion } from "@/features/zec/photoReadActions";
import { photoAsJpeg, uploadSigned } from "@/features/zec/uploadFile";
import { loadPdfjs, renderPage } from "@/features/zec/PdfImport";

// "📷 Read questions from photos" (owner, 12 Dec 2026): photos of the paper's pages → the AI reader types the
// questions → each question's diagram is cut out of the photo and attached to that question number.

type Row = PhotoQuestion & { key: string; include: boolean; replaceText: boolean; exists: boolean; crop: Blob | null; preview: string | null; imagePath: string | null };

const field = "w-full rounded-lg border border-black/20 px-2 py-1.5 text-sm dark:border-white/20 dark:bg-zinc-900";
const keyOf = (l: string) => l.toLowerCase().replace(/^\s*(?:q(?:uestion)?|no)\.?\s*/, "").replace(/[^0-9a-z]+/g, "");

async function cutOut(photo: File, box: [number, number, number, number]): Promise<Blob | null> {
  const url = URL.createObjectURL(photo);
  try {
    const img = new Image();
    await new Promise<void>((ok, bad) => {
      img.onload = () => ok();
      img.onerror = () => bad(new Error("load"));
      img.src = url;
    });
    const [y0, x0, y1, x1] = box;
    const pad = 12; // a little margin around the diagram (on the 0–1000 scale)
    const sx = Math.max(0, ((x0 - pad) / 1000) * img.naturalWidth);
    const sy = Math.max(0, ((y0 - pad) / 1000) * img.naturalHeight);
    const sw = Math.min(img.naturalWidth - sx, ((x1 - x0 + 2 * pad) / 1000) * img.naturalWidth);
    const sh = Math.min(img.naturalHeight - sy, ((y1 - y0 + 2 * pad) / 1000) * img.naturalHeight);
    if (sw < 20 || sh < 20) return null;
    const c = document.createElement("canvas");
    c.width = Math.round(sw);
    c.height = Math.round(sh);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoQuestionsReader({ submissionId, existingLabels, paperUrl }: { submissionId: string; existingLabels: string[]; paperUrl?: string | null }) {
  const router = useRouter();
  const known = useRef(new Set(existingLabels.map(keyOf)));
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  /** The teacher's uploaded paper (a PDF, often made from photos): each page becomes a picture for the reader. */
  async function readPaper() {
    if (!paperUrl) return;
    setBusy(true);
    setMsg("Opening the teacher's paper…");
    try {
      const bytes = await (await fetch(paperUrl)).arrayBuffer();
      const lib = await loadPdfjs();
      const pdf = await lib.getDocument({ data: bytes }).promise;
      const pages: File[] = [];
      for (let n = 1; n <= Math.min(pdf.numPages, 20); n++) {
        setMsg(`Preparing page ${n} of ${pdf.numPages}…`);
        const canvas = await renderPage(pdf, n, 2);
        const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.88));
        pages.push(new File([blob], `page-${n}.jpg`, { type: "image/jpeg" }));
      }
      setBusy(false);
      await read(pages);
    } catch {
      setBusy(false);
      setMsg("The teacher's paper could not be opened here. If it is a Word file, use the import above instead.");
    }
  }

  async function read(files: FileList | File[] | null) {
    if (!files?.length) return;
    setBusy(true);
    const found: Row[] = [];
    try {
      for (const [i, picked] of Array.from(files).entries()) {
        setMsg(`Photo ${i + 1} of ${files.length}: preparing…`);
        const photo = await photoAsJpeg(picked);
        if (typeof photo === "string") {
          setMsg(`${picked.name}: ${photo}`);
          continue;
        }
        const t = await uploadTicket("image", photo.name);
        if ("error" in t) {
          setMsg(t.error);
          continue;
        }
        const up = await uploadSigned(t.path, t.token, photo);
        if (up) {
          setMsg(up);
          continue;
        }
        setMsg(`Photo ${i + 1} of ${files.length}: the AI reader is typing the questions (up to a minute)…`);
        const r = await readQuestionPhoto(t.path);
        if (r.error || !r.questions) {
          setMsg(`Photo ${i + 1}: ${r.error}`);
          continue;
        }
        for (const q of r.questions) {
          const crop = q.figure ? await cutOut(photo, q.figure) : null;
          const exists = known.current.has(keyOf(q.label));
          found.push({ ...q, key: `${i}-${q.label}-${found.length}`, include: true, replaceText: !exists, exists, crop, preview: crop ? URL.createObjectURL(crop) : null, imagePath: null });
        }
      }
      setRows((r) => [...r, ...found]);
      setMsg(found.length ? `${found.length} question(s) read. Check them, then save.` : msg);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const chosen = rows.filter((r) => r.include);
    if (!chosen.length) return setMsg("Tick at least one question.");
    setBusy(true);
    try {
      const items = [];
      for (const [i, r] of chosen.entries()) {
        let imagePath = r.imagePath;
        if (r.crop && !imagePath) {
          setMsg(`Uploading picture ${i + 1}…`);
          const t = await uploadTicket("image", "figure.jpg");
          if ("error" in t) return setMsg(t.error);
          const up = await uploadSigned(t.path, t.token, new File([r.crop], "figure.jpg", { type: "image/jpeg" }));
          if (up) return setMsg(up);
          imagePath = t.path;
        }
        items.push({ label: r.label, prompt: r.prompt, options: r.options, imagePath, replaceText: r.replaceText });
      }
      setMsg("Saving…");
      const res = await savePhotoQuestions(submissionId, items);
      setMsg(res.error ?? res.ok ?? "");
      if (res.ok) {
        setRows([]);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  const patch = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-foreground/75">
        The AI reader types each question (school names become ZIVA EXAMINATION CONSULT) and its options, and cuts out each question&apos;s diagram. For questions already in the bank,
        the picture is attached (and the text replaced only if you tick it); new question numbers are added.
      </p>
      {paperUrl && (
        <button type="button" disabled={busy} onClick={() => void readPaper()} className="self-start rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white disabled:opacity-50">
          🤖 Read the teacher&apos;s paper
        </button>
      )}
      <p className="text-xs text-foreground/60">Or choose photos of the pages yourself:</p>
      <input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => void read(e.target.files)} className={field} />
      {msg && <p className="font-semibold">{msg}</p>}
      {rows.length > 0 && (
        <>
          <ul className="flex flex-col gap-3">
            {rows.map((r) => (
              <li key={r.key} className="rounded-xl border border-black/10 p-3 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1 font-semibold">
                    <input type="checkbox" checked={r.include} onChange={(e) => patch(r.key, { include: e.target.checked })} /> Question
                  </label>
                  <input value={r.label} onChange={(e) => patch(r.key, { label: e.target.value, exists: known.current.has(keyOf(e.target.value)) })} className="w-20 rounded-lg border px-2 py-1" />
                  <span className={`rounded-full px-2 text-xs ${r.exists ? "bg-sky-100 text-sky-900" : "bg-amber-100 text-amber-900"}`}>{r.exists ? "already in the bank" : "new question"}</span>
                  {r.exists && (
                    <label className="flex items-center gap-1 text-xs">
                      <input type="checkbox" checked={r.replaceText} onChange={(e) => patch(r.key, { replaceText: e.target.checked })} /> replace its text and options too
                    </label>
                  )}
                </div>
                <textarea value={r.prompt} onChange={(e) => patch(r.key, { prompt: e.target.value })} rows={3} className={`${field} mt-2`} />
                <textarea
                  value={r.options.join("\n")}
                  onChange={(e) => patch(r.key, { options: e.target.value.split("\n") })}
                  rows={Math.max(2, r.options.length)}
                  placeholder="Options, one per line (empty if none)"
                  className={`${field} mt-1`}
                />
                {r.preview ? (
                  <div className="mt-2 flex items-start gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.preview} alt={`Picture for question ${r.label}`} className="max-h-48 rounded border" />
                    <button type="button" onClick={() => patch(r.key, { crop: null, preview: null })} className="text-xs underline">
                      No picture
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-foreground/60">No picture for this question.</p>
                )}
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy} onClick={() => void save()} className="self-start rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white disabled:opacity-50">
            {busy ? "Saving…" : "Save to this paper"}
          </button>
        </>
      )}
    </div>
  );
}
