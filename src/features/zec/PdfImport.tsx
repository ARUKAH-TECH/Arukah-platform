"use client";

import { preparePhoto, uploadSigned } from "@/features/zec/uploadFile";
import { cropPhoto } from "@/features/zec/cropPhoto";
import { useState } from "react";
import { applyScheme, importQuestions, registerPaper, uploadTicket, type DraftQuestion } from "@/features/zec/bankActions";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { tableToLines, untable } from "@/features/zec/untable";

// Reads a PDF in the admin's browser (pdf.js), using on-device text
// recognition (Tesseract) for scanned pages, and splits it into numbered
// questions for review. Nothing is saved until the admin presses Save.

const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
const PDFJS_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const MAMMOTH = "https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js";

/** "pdf", "docx" or "doc", from a file name or a storage path (signed URLs keep the path before "?"). */
export function docKind(name: string): "pdf" | "docx" | "doc" {
  const ext = (name.split("?")[0].split(".").pop() ?? "").toLowerCase();
  return ext === "docx" ? "docx" : ext === "doc" ? "doc" : "pdf";
}

function loadMammoth(): Promise<any> {
  const w = window as any;
  if (w.mammoth) return Promise.resolve(w.mammoth);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = MAMMOTH;
    s.onload = () => resolve(w.mammoth);
    s.onerror = () => reject(new Error("the Word reader could not load (check your internet)"));
    document.head.appendChild(s);
  });
}

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Lines of a .docx file. Tables are taken apart row by row (see untable.ts), so a question or answer
 *  table becomes one numbered line per question instead of one line per cell. */
async function docxLines(bytes: ArrayBuffer): Promise<string[]> {
  const mammoth = await loadMammoth();
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: bytes });
  const body = new DOMParser().parseFromString(String(html), "text/html").body;
  const lines: string[] = [];
  const text = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
  const walk = (el: Element) => {
    if (el.tagName === "TABLE") {
      const rows = Array.from((el as HTMLTableElement).rows).map((tr) => Array.from(tr.cells).map((td) => text(td)));
      lines.push(...tableToLines(rows));
    } else if (el.tagName === "UL" || el.tagName === "OL") {
      for (const li of Array.from(el.children)) {
        const nested = Array.from(li.children).filter((c) => ["UL", "OL", "TABLE"].includes(c.tagName));
        const own = Array.from(li.childNodes)
          .filter((n) => !(n instanceof Element && ["UL", "OL", "TABLE"].includes(n.tagName)))
          .map((n) => n.textContent ?? "")
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (own) lines.push(own);
        nested.forEach(walk);
      }
    } else if (el.querySelector("table")) {
      Array.from(el.children).forEach(walk);
    } else {
      const t = text(el);
      if (t) lines.push(t);
    }
  };
  Array.from(body.children).forEach(walk);
  return untable(lines);
}
const nativeImport = new Function("u", "return import(u)") as (u: string) => Promise<any>;

export async function loadPdfjs() {
  const lib = await nativeImport(PDFJS);
  lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  return lib;
}

function loadTesseract(): Promise<any> {
  const w = window as any;
  if (w.Tesseract) return Promise.resolve(w.Tesseract);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = TESSERACT;
    s.onload = () => resolve(w.Tesseract);
    s.onerror = () => reject(new Error("Text recognition could not load."));
    document.head.appendChild(s);
  });
}

export async function renderPage(pdf: any, n: number, scale = 2): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(n);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
  return canvas;
}

async function pageLines(pdf: any, n: number): Promise<string[]> {
  const page = await pdf.getPage(n);
  const content = await page.getTextContent();
  const rows = new Map<number, { x: number; s: string }[]>();
  for (const it of content.items as { str: string; transform: number[] }[]) {
    if (!it.str.trim()) continue;
    const y = Math.round(it.transform[5] / 3) * 3;
    const row = rows.get(y) ?? [];
    row.push({ x: it.transform[4], s: it.str });
    rows.set(y, row);
  }
  return [...rows.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, r]) => r.sort((a, b) => a.x - b.x).map((p) => p.s).join(" ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];
const TOP = /^(?:Q(?:uestion)?\.?\s*)?(\d{1,2})\s*[.):]\s*(.*)$/i;
const PAREN = /^\(?([a-z]{1,4})\)\s*(.*)$/;
const OPT = /^\(?([A-F])\)?[.)]\s+(.*)$/;
const MARKS = /[[(]\s*(\d{1,2}(?:\.\d)?)\s*marks?\s*[\])]/i;

type Raw = { key: string; parentKey: string | null; label: string; prompt: string; options: string[]; marks: number; children: number; scheme: string };

// Some papers have the answers mixed in. Two kinds are separated so learners
// never see them while writing:
//   1. A heading such as "MARKING SCHEME", "ANSWERS" or "ANSWER KEY": everything after it.
//   2. A line (or the end of a line) starting "Answer:", "Ans:", "Correct answer:", "Solution:" or "Marking points:".
// Also catches headings with words after them, e.g. "ANSWER KEY – TEACHER'S COPY", "MARKING SCHEME FOR SECTION A".
const SCHEME_HEAD =
  /^\s*(?:marking\s+scheme|mark(?:ing)?\s+guide|mark\s+scheme|answer\s+key|answer\s+sheet|answers?|solutions?|suggested\s+answers?)\b(?:\s*[:.]?\s*$|\s*[:.\-–—(].*$|\s+(?:for|to|teacher'?s?|section|key|copy|only)\b.*$)/i;
const NUM_LINE = /^\s*(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[.):\-]?\s+(.*)$/i;
const INLINE_ANS = /^(.*?)\b(?:ans(?:wer)?s?|correct\s+answer|solution|marking\s+(?:scheme|points?))\s*:\s*(.+)$/i;

/** Splits off a marking-scheme section that follows the questions. */
export function splitScheme(lines: string[]): { qLines: string[]; sLines: string[] } {
  // 1. A heading after some questions (not one in the instructions at the top).
  let at = lines.findIndex((l, i) => i > 3 && SCHEME_HEAD.test(l));
  let skip = 1;
  // 2. No heading: the numbering starts again at 1 with short lines ("1 B", "2. A") = an answer list.
  if (at < 0) {
    let highest = 0;
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(NUM_LINE);
      if (!m) continue;
      const n = Number(m[1]);
      if (n === 1 && highest >= 3 && m[2].replace(MARKS, "").trim().length <= 40) {
        const next = lines.slice(i + 1, i + 4).filter((l) => NUM_LINE.test(l));
        if (next.length >= 2 && next.every((l) => (l.match(NUM_LINE)?.[2] ?? "").replace(MARKS, "").trim().length <= 60)) {
          at = i;
          skip = 0;
          break;
        }
      }
      highest = Math.max(highest, n);
    }
  }
  if (at < 0) return { qLines: lines, sLines: [] };
  // Answer lines like "1 B" (no dot) are read as "1. B".
  const sLines = lines.slice(at + skip).map((l) => l.replace(/^\s*(\d{1,3})\s+(?=\S)/, "$1. "));
  return { qLines: lines.slice(0, at), sLines };
}

/** Questions with any answers found in the paper moved into `scheme` (hidden from learners). */
function questionsAndAnswers(lines: string[]): { raw: Raw[]; moved: number } {
  const { qLines, sLines } = splitScheme(lines);
  const raw = parseQuestions(qLines);
  let moved = raw.filter((r) => r.scheme).length;
  if (sLines.length) {
    const byLabel = new Map(raw.map((r) => [r.label.replace(/\s+/g, "").toLowerCase(), r]));
    for (const a of parseQuestions(sLines)) {
      const r = byLabel.get(a.label.replace(/\s+/g, "").toLowerCase());
      const text = [a.prompt, ...a.options, a.scheme].join("\n").trim();
      if (r && text) {
        if (!r.scheme) moved += 1;
        r.scheme = [r.scheme, text].filter(Boolean).join("\n");
      }
    }
  }
  return { raw, moved };
}

export function parseQuestions(lines: string[]): Raw[] {
  const out: Raw[] = [];
  let top: Raw | null = null;
  let letter: Raw | null = null;
  let lastLetter = "";
  let cur: Raw | null = null;
  let inOption = false;
  const add = (label: string, parent: Raw | null, prompt: string): Raw => {
    const r: Raw = { key: `k${out.length}`, parentKey: parent?.key ?? null, label, prompt, options: [], marks: 0, children: 0, scheme: "" };
    if (parent) parent.children += 1;
    out.push(r);
    inOption = false;
    return r;
  };
  for (const raw of lines) {
    let line = raw;
    const m = line.match(MARKS);
    let marks = 0;
    if (m) {
      marks = Number(m[1]);
      line = line.replace(MARKS, "").trim();
    }
    // An answer written into the question goes to the marking scheme, not the question.
    const ia = line.match(INLINE_ANS);
    let answer = "";
    if (ia && (cur || ia[1].trim())) {
      answer = ia[2].trim();
      line = ia[1].trim();
      if (!line) {
        if (cur) {
          cur.scheme = [cur.scheme, answer].filter(Boolean).join("\n");
          if (marks) cur.marks += marks;
        }
        continue;
      }
    }
    const t = line.match(TOP);
    const p = line.match(PAREN);
    const o = line.match(OPT);
    if (t && Number(t[1]) > 0 && (!top || Number(t[1]) !== Number(top.label))) {
      top = add(t[1], null, t[2]);
      letter = null;
      lastLetter = "";
      cur = top;
    } else if (p && top) {
      const tok = p[1].toLowerCase();
      const isRoman = ROMAN.includes(tok) && !(tok === "i" && lastLetter === "h") && !(tok === "v" && lastLetter === "u") && !(tok === "x" && lastLetter === "w");
      if (isRoman && letter) {
        cur = add(`${top.label}(${lastLetter})(${tok})`, letter, p[2]);
      } else if (tok.length === 1) {
        lastLetter = tok;
        letter = add(`${top.label}(${tok})`, top, p[2]);
        cur = letter;
      } else if (cur) {
        cur.prompt += ` ${line}`;
      }
    } else if (o && cur) {
      cur.options.push(o[2]);
      inOption = true;
    } else if (cur) {
      if (inOption && cur.options.length) cur.options[cur.options.length - 1] += ` ${line}`;
      else cur.prompt += (cur.prompt ? " " : "") + line;
    }
    if (marks && cur) cur.marks += marks;
    if (answer && cur) cur.scheme = [cur.scheme, answer].filter(Boolean).join("\n");
  }
  return out;
}

function toDrafts(raw: Raw[]): DraftQuestion[] {
  return raw.map((r) => {
    const qtype: DraftQuestion["qtype"] = r.children > 0 && r.options.length < 2 ? "heading" : r.options.length >= 2 ? "mcq" : r.marks > 0 && r.marks <= 2 ? "short" : "essay";
    return {
      key: r.key,
      parentKey: r.parentKey,
      label: r.label,
      qtype,
      prompt: r.prompt.trim() || `Question ${r.label}`,
      options: r.options,
      marks: qtype === "heading" ? 0 : r.marks || (qtype === "mcq" ? 1 : 0),
      is_drawing: /\b(draw|sketch|illustrate)\b/i.test(r.prompt),
      include: true,
      imagePath: null,
      scheme: r.scheme,
    };
  });
}

/** All text lines of a PDF (with on-device reading of scanned pages) or a .docx file. */
export async function fileLines(bytes: ArrayBuffer, type: "pdf" | "docx" | "doc", onStatus?: (m: string) => void): Promise<string[]> {
  if (type === "doc") throw new Error("old Word (.doc) files cannot be read here");
  if (type === "docx") return docxLines(bytes);
  const lib = await loadPdfjs();
  const doc = await lib.getDocument({ data: bytes }).promise;
  const all: string[] = [];
  let tesseract: any = null;
  for (let n = 1; n <= doc.numPages; n++) {
    let ls = await pageLines(doc, n);
    if (ls.join("").length < 40) {
      onStatus?.(`Page ${n} is a picture: reading it on this phone (this can take a minute)…`);
      tesseract ??= await loadTesseract();
      const canvas = await renderPage(doc, n, 2);
      const { data } = await tesseract.recognize(canvas, "eng");
      ls = String(data.text).split(/\n+/).map((x: string) => x.trim()).filter(Boolean);
    }
    all.push(...ls);
  }
  return untable(all);
}

/** Questions (answers separated into each one's `scheme`), plus answers from a separate scheme file if given. */
export function questionsFrom(paper: string[], scheme?: string[]): DraftQuestion[] {
  const drafts = toDrafts(questionsAndAnswers(paper).raw);
  if (scheme?.length) {
    const byLabel = new Map(drafts.map((d) => [d.label.replace(/\s+/g, "").toLowerCase(), d]));
    for (const a of parseQuestions(scheme)) {
      const d = byLabel.get(a.label.replace(/\s+/g, "").toLowerCase());
      const t = [a.prompt, ...a.options, a.scheme].join("\n").trim();
      if (d && t) d.scheme = [d.scheme, t].filter(Boolean).join("\n");
    }
  }
  return drafts;
}

export type ImportPreset = {
  submissionId: string;
  classId: string;
  subjectId: string;
  questionPaper: { id: string; url: string } | null;
  scheme: { id: string; url: string } | null;
};

export function PdfImport({
  classes,
  subjects,
  papers,
  preset,
}: {
  classes: { id: string; name: string }[];
  subjects: { id: string; name: string }[];
  papers: { id: string; title: string }[];
  preset?: ImportPreset;
}) {
  const [mode, setMode] = useState<"questions" | "scheme">("questions");
  const [status, setStatus] = useState("");
  const [pdf, setPdf] = useState<any>(null);
  const [pages, setPages] = useState(0);
  const [paperId, setPaperId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftQuestion[]>([]);
  const [scheme, setScheme] = useState<{ label: string; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");

  async function upload(file: File, kind: "paper" | "image"): Promise<string | null> {
    const t = await uploadTicket(kind, file.name);
    if ("error" in t) {
      setStatus(t.error);
      return null;
    }
    const type = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", doc: "application/msword" } as const;
    const contentType = kind === "paper" ? type[docKind(t.path)] : file.type || "image/jpeg";
    const error = await uploadSigned(t.path, t.token, file, contentType);
    if (error) {
      setStatus(error);
      return null;
    }
    return t.path;
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setResult("");
    setDrafts([]);
    setScheme([]);
    try {
      setStatus("Uploading the file…");
      const path = await upload(file, "paper");
      if (!path) return;
      const reg = await registerPaper(mode, file.name.replace(/\.(pdf|docx?)$/i, ""), path);
      if (reg.error) return setStatus(reg.error);
      setPaperId(reg.id ?? null);
      await readDoc(await file.arrayBuffer(), mode, docKind(file.name));
    } catch (e) {
      setStatus(`Could not read this file: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  /** Reads a teacher's PDF that is already stored (no new upload). */
  async function onStored(which: "questions" | "scheme") {
    const src = which === "questions" ? preset?.questionPaper : preset?.scheme;
    if (!src) return;
    setMode(which);
    setBusy(true);
    setResult("");
    setDrafts([]);
    setScheme([]);
    try {
      setPaperId(src.id);
      setStatus("Opening the teacher's file…");
      const res = await fetch(src.url);
      if (!res.ok) throw new Error("the file could not be opened (the link may have expired: reload the page)");
      await readDoc(await res.arrayBuffer(), which, docKind(new URL(src.url).pathname));
    } catch (e) {
      setStatus(`Could not read this file: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function readDoc(bytes: ArrayBuffer, kind: "questions" | "scheme", type: "pdf" | "docx" | "doc" = "pdf") {
    if (type === "doc") {
      setStatus(
        "This is an old Word file (.doc), which cannot be read here. Open it with the button above and type the questions, or ask the teacher to save it as .docx or PDF and resubmit.",
      );
      return;
    }
    if (type === "docx") {
      setStatus("Reading the Word file…");
      setPdf(null);
      setPages(0);
      const all = await docxLines(bytes);
      if (kind === "questions") {
        const { raw, moved } = questionsAndAnswers(all);
        setDrafts(toDrafts(raw));
        setStatus(
          `${raw.length} questions and parts found.${moved ? ` Answers found in the paper for ${moved} of them were moved to the marking scheme (learners will not see them).` : ""} Pictures in Word files are not copied: attach them below. Check each one, then save.`,
        );
      } else {
        const raw = parseQuestions(all);
        setScheme(raw.map((r) => ({ label: r.label, text: [r.prompt, ...r.options].join("\n").trim() })));
        setStatus(`${raw.length} answers found. Check them, choose the question paper, then save.`);
      }
      return;
    }
    {
      setStatus("Reading the PDF…");
      const lib = await loadPdfjs();
      const doc = await lib.getDocument({ data: bytes }).promise;
      setPdf(doc);
      setPages(doc.numPages);
      const all: string[] = [];
      let tesseract: any = null;
      for (let n = 1; n <= doc.numPages; n++) {
        let ls = await pageLines(doc, n);
        if (ls.join("").length < 40) {
          setStatus(`Page ${n} is scanned: recognising the text on this device (this can take a minute)…`);
          tesseract ??= await loadTesseract();
          const canvas = await renderPage(doc, n, 2);
          const { data } = await tesseract.recognize(canvas, "eng");
          ls = String(data.text).split(/\n+/).map((x: string) => x.trim()).filter(Boolean);
        }
        all.push(...untable(ls));
      }
      if (kind === "questions") {
        const { raw, moved } = questionsAndAnswers(all);
        setDrafts(toDrafts(raw));
        setStatus(
          `${raw.length} questions and parts found.${moved ? ` Answers found in the paper for ${moved} of them were moved to the marking scheme (learners will not see them).` : ""} Check each one, correct it, then save.`,
        );
      } else {
        const raw = parseQuestions(all);
        setScheme(raw.map((r) => ({ label: r.label, text: [r.prompt, ...r.options].join("\n").trim() })));
        setStatus(`${raw.length} answers found. Check them, choose the question paper, then save.`);
      }
    }
  }

  function patch(i: number, p: Partial<DraftQuestion>) {
    setDrafts((d) => d.map((x, j) => (j === i ? { ...x, ...p } : x)));
  }

  async function attachPage(i: number, n: number) {
    if (!pdf || !n) return;
    setBusy(true);
    try {
      const canvas = await renderPage(pdf, n, 2);
      const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.9));
      // Cut the diagram out of the whole page.
      const cut = await cropPhoto(new File([blob], `page-${n}.jpg`, { type: "image/jpeg" }), `Page ${n}: crop the picture for this question`);
      if (!cut) return;
      const path = await upload(cut, "image");
      if (path) patch(i, { imagePath: path });
    } finally {
      setBusy(false);
    }
  }

  async function attachFile(i: number, picked: File | undefined) {
    if (!picked) return;
    setBusy(true);
    try {
      const file = await preparePhoto(picked);
      if (typeof file === "string") return setStatus(file);
      const path = await upload(file, "image");
      if (path) patch(i, { imagePath: path });
    } finally {
      setBusy(false);
    }
  }

  async function saveQuestions(form: HTMLFormElement) {
    const fd = new FormData(form);
    setBusy(true);
    const r = await importQuestions({
      classId: String(fd.get("class")),
      subjectId: String(fd.get("subject")),
      paperId,
      strand: String(fd.get("strand") ?? ""),
      topic: String(fd.get("topic") ?? ""),
      items: drafts,
      submissionId: preset?.submissionId ?? null,
    });
    setBusy(false);
    setResult(r.ok ?? r.error ?? "");
    if (r.ok) setDrafts([]);
  }

  async function saveScheme(form: HTMLFormElement) {
    const fd = new FormData(form);
    setBusy(true);
    const r = await applyScheme({ questionPaperId: String(fd.get("qpaper")), schemePaperId: paperId, items: scheme });
    setBusy(false);
    setResult(r.ok ?? r.error ?? "");
    if (r.ok) setScheme([]);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setMode("questions")} className={mode === "questions" ? primaryButtonClasses : secondaryButtonClasses}>
          Question paper
        </button>
        <button type="button" onClick={() => setMode("scheme")} className={mode === "scheme" ? primaryButtonClasses : secondaryButtonClasses}>
          Marking scheme
        </button>
      </div>
      {preset && (
        <div className="flex flex-col gap-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-950">
          <p className="font-semibold">Read the teacher&apos;s documents (no need to upload them again):</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !preset.questionPaper} onClick={() => void onStored("questions")} className={primaryButtonClasses}>
              1. Read the question paper
            </button>
            <button type="button" disabled={busy || !preset.scheme} onClick={() => void onStored("scheme")} className={secondaryButtonClasses}>
              2. Read the marking scheme
            </button>
          </div>
          <p>Or upload a corrected PDF or Word file below.</p>
        </div>
      )}
      <label className="text-sm font-semibold">
        Choose the {mode === "questions" ? "question paper" : "marking scheme"} (PDF or Word)
        <input type="file" accept=".pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword" disabled={busy} onChange={(e) => void onFile(e.target.files?.[0])} className={fieldClasses} />
      </label>
      {status && <p className="rounded-lg bg-black/5 p-3 text-sm dark:bg-white/10">{status}</p>}
      {result && <p className="rounded-lg bg-green-50 p-3 text-sm font-semibold text-green-900">{result}</p>}

      {mode === "questions" && drafts.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveQuestions(e.currentTarget);
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm">
              Class
              <select name="class" required defaultValue={preset?.classId} className={fieldClasses}>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Subject
              <select name="subject" required defaultValue={preset?.subjectId} className={fieldClasses}>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Strand (optional, for all)
              <input name="strand" className={fieldClasses} />
            </label>
            <label className="text-sm">
              Topic (optional, for all)
              <input name="topic" className={fieldClasses} />
            </label>
          </div>
          <ol className="flex flex-col gap-3">
            {drafts.map((d, i) => (
              <li key={d.key} className={`rounded-xl border p-3 ${d.include ? "border-black/15 dark:border-white/15" : "border-dashed opacity-60"}`} style={{ marginLeft: d.parentKey ? 16 : 0 }}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={d.include} onChange={(e) => patch(i, { include: e.target.checked })} /> Keep
                  </label>
                  <input value={d.label} onChange={(e) => patch(i, { label: e.target.value })} className={`${fieldClasses} mt-0 w-24`} aria-label="Number" />
                  <select value={d.qtype} onChange={(e) => patch(i, { qtype: e.target.value as DraftQuestion["qtype"] })} className={`${fieldClasses} mt-0 w-auto`} aria-label="Type">
                    <option value="heading">Heading / main question</option>
                    <option value="mcq">Multiple choice</option>
                    <option value="tf">True or false</option>
                    <option value="gap">Fill in the gap</option>
                    <option value="short">Short answer</option>
                    <option value="essay">Essay / theory</option>
                    <option value="practical">Practical / project</option>
                  </select>
                  {d.qtype !== "heading" && (
                    <label className="flex items-center gap-1">
                      Marks
                      <input type="number" min={0} max={100} step={0.5} value={d.marks} onChange={(e) => patch(i, { marks: Number(e.target.value) })} className={`${fieldClasses} mt-0 w-20`} />
                    </label>
                  )}
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={d.is_drawing} onChange={(e) => patch(i, { is_drawing: e.target.checked })} /> Drawing (not scored)
                  </label>
                </div>
                <textarea value={d.prompt} onChange={(e) => patch(i, { prompt: e.target.value })} rows={2} className={fieldClasses} aria-label="Question" />
                {d.qtype !== "heading" && (
                  <textarea
                    value={d.scheme ?? ""}
                    onChange={(e) => patch(i, { scheme: e.target.value })}
                    rows={d.scheme ? 2 : 1}
                    className={`${fieldClasses} border-green-300 bg-green-50/60 dark:bg-green-950/20`}
                    aria-label="Answer / marking scheme"
                    placeholder="Answer / marking scheme (hidden from learners until results are released). For choice questions write the letter, e.g. B"
                  />
                )}
                {d.qtype === "mcq" && (
                  <textarea
                    value={d.options.join("\n")}
                    onChange={(e) => patch(i, { options: e.target.value.split("\n") })}
                    rows={4}
                    className={fieldClasses}
                    aria-label="Options, one per line"
                    placeholder="Options, one per line"
                  />
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  {d.imagePath ? <span className="font-semibold text-green-800">🖼️ Picture attached</span> : <span className="text-foreground/60">No picture</span>}
                  {pages > 0 && (
                  <select defaultValue="" onChange={(e) => void attachPage(i, Number(e.target.value))} disabled={busy} className={`${fieldClasses} mt-0 w-auto text-xs`}>
                    <option value="">Use a PDF page as the picture…</option>
                    {Array.from({ length: pages }, (_, n) => (
                      <option key={n + 1} value={n + 1}>
                        Page {n + 1}
                      </option>
                    ))}
                  </select>
                  )}
                  <label className="cursor-pointer underline">
                    or upload a picture
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => void attachFile(i, e.target.files?.[0])} />
                  </label>
                  {d.imagePath && (
                    <button type="button" onClick={() => patch(i, { imagePath: null })} className="underline">
                      remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <button disabled={busy} className={primaryButtonClasses}>
            Save the kept questions to the bank
          </button>
        </form>
      )}

      {mode === "scheme" && scheme.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveScheme(e.currentTarget);
          }}
          className="flex flex-col gap-3"
        >
          <label className="text-sm font-semibold">
            Which question paper is this marking scheme for?
            <select name="qpaper" required defaultValue={preset?.questionPaper?.id} className={fieldClasses}>
              {papers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          <ol className="flex flex-col gap-2">
            {scheme.map((s, i) => (
              <li key={i} className="grid grid-cols-[5rem_1fr] gap-2">
                <input value={s.label} onChange={(e) => setScheme((x) => x.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} className={`${fieldClasses} mt-0`} />
                <textarea value={s.text} rows={2} onChange={(e) => setScheme((x) => x.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)))} className={`${fieldClasses} mt-0`} />
              </li>
            ))}
          </ol>
          <p className="text-xs text-foreground/60">A single letter (for example B) sets the correct option of a multiple-choice question. Other text becomes the marking points.</p>
          <button disabled={busy} className={primaryButtonClasses}>
            Add these answers to the questions
          </button>
        </form>
      )}
    </div>
  );
}
