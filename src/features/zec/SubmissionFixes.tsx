"use client";

import { useState } from "react";
import { fixImageTicket, saveFixes, type FixItem } from "@/features/zec/fixActions";
import { preparePhoto, uploadSigned } from "@/features/zec/uploadFile";

// Missing pictures and marking-scheme answers, sent by question number (owner, 12 Dec 2026).
// A picture named after its question ("5.jpg", "Q7a.png") gets its number filled in automatically.

const field = "w-full rounded-lg border border-black/20 px-3 py-2 text-base dark:border-white/20 dark:bg-zinc-900";
const numberFrom = (name: string) => {
  const stem = name.replace(/\.[a-z0-9]+$/i, "");
  // Only a name that is just the number ("5", "Q7a", "question 12(b)"); camera names like IMG_20261212 are left for the teacher.
  const m = stem.trim().match(/^(?:q(?:uestion)?|no)?\s*\.?\s*(\d{1,3}\s*(?:\(?[a-h]\)?)?\s*(?:\(?(?:i{1,3}|iv|v|vi{0,3}|ix|x)\)?)?)$/i);
  return m ? m[1].replace(/\s+/g, "") : "";
};

/** "5. B" / "7(a) Photosynthesis…" / "Q12 - True", one per line → answers by number. */
function parseAnswers(text: string): FixItem[] {
  const out: FixItem[] = [];
  for (const raw of text.split(/\n+/)) {
    const m = raw.trim().match(/^(?:q(?:uestion)?\.?\s*)?(\d{1,3}\s*(?:\(\s*[a-z]{1,4}\s*\)|[a-h](?![a-z]))?\s*(?:\(\s*[ivx]{1,4}\s*\))?)\s*[.):\-–]?\s+(.+)$/i);
    if (m) out.push({ label: m[1].replace(/\s+/g, ""), kind: "scheme", text: m[2] });
    else if (out.length && raw.trim()) out[out.length - 1].text += `\n${raw.trim()}`;
  }
  return out;
}

export function SubmissionFixes({ submissionId }: { submissionId: string }) {
  const [files, setFiles] = useState<{ file: File; label: string }[]>([]);
  const [answers, setAnswers] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function send() {
    const items: FixItem[] = [];
    setBusy(true);
    try {
      for (const [i, f] of files.entries()) {
        if (!/\d/.test(f.label)) {
          setMsg(`Give picture ${i + 1} (${f.file.name}) its question number.`);
          return;
        }
        setMsg(`Uploading picture ${i + 1} of ${files.length}…`);
        const photo = await preparePhoto(f.file, `Picture for question ${f.label || "?"}`);
        if (typeof photo === "string") {
          setMsg(`${f.file.name}: ${photo}`);
          return;
        }
        const t = await fixImageTicket(submissionId, photo.name);
        if ("error" in t) {
          setMsg(t.error);
          return;
        }
        const err = await uploadSigned(t.path, t.token, photo);
        if (err) {
          setMsg(`${f.file.name}: ${err}`);
          return;
        }
        items.push({ label: f.label, kind: "image", imagePath: t.path });
      }
      const parsed = parseAnswers(answers);
      if (answers.trim() && !parsed.length) {
        setMsg('Start each answer with its question number, for example "5. B" or "7(a) Photosynthesis…".');
        return;
      }
      items.push(...parsed);
      if (!items.length) {
        setMsg("Choose pictures or type answers first.");
        return;
      }
      setMsg("Saving…");
      const r = await saveFixes(submissionId, items);
      setMsg(r.error ?? r.ok ?? "");
      if (r.ok) {
        setFiles([]);
        setAnswers("");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm font-semibold">Pictures (diagrams, maps, figures)</p>
        <p className="mb-2 text-xs text-foreground/60">Choose one or more pictures. Name the file with its question number (e.g. 5.jpg or Q7a.png) and the number fills in by itself, or type it.</p>
        <input
          type="file"
          multiple
          accept="image/*"
          disabled={busy}
          onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? []).map((file) => ({ file, label: numberFrom(file.name) }))])}
          className={field}
        />
        {files.length > 0 && (
          <ul className="mt-2 flex flex-col gap-2">
            {files.map((f, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{f.file.name}</span>
                <input
                  value={f.label}
                  onChange={(e) => setFiles(files.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))}
                  placeholder="Question no."
                  aria-label={`Question number for ${f.file.name}`}
                  className="w-28 rounded-lg border border-black/20 px-2 py-1.5 dark:border-white/20 dark:bg-zinc-900"
                />
                <button type="button" onClick={() => setFiles(files.filter((_, k) => k !== i))} className="text-xs underline">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <label className="text-sm font-semibold">
        Marking-scheme answers that were left out
        <span className="mb-2 block text-xs font-normal text-foreground/60">One per line, starting with the question number: &quot;5. B&quot;, &quot;7(a) Photosynthesis is …&quot;, &quot;12 True&quot;.</span>
        <textarea value={answers} onChange={(e) => setAnswers(e.target.value)} rows={5} disabled={busy} className={field} placeholder={"5. B\n7(a) Photosynthesis is the process by which…"} />
      </label>
      <button type="button" disabled={busy} onClick={() => void send()} className="self-start rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white disabled:opacity-50">
        {busy ? "Sending…" : "Send to ZIVA"}
      </button>
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}
