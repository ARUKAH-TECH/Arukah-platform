"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { docKind, fileLines, questionsFrom } from "@/features/zec/PdfImport";
import { approveSimple, returnSubmission } from "@/features/zec/teacherAdminActions";
import type { DraftQuestion } from "@/features/zec/bankActions";

// The simple review of a teacher's submission: the file is read on this phone,
// then the admin sees (1) the questions learners will see and (2) the marking
// scheme, which only the admin sees. Then: Approve, Return or Reject.

export function SimpleReview({
  id,
  paperUrl,
  schemeUrl,
  alreadyExtracted,
}: {
  id: string;
  paperUrl: string | null;
  schemeUrl: string | null;
  /** Questions already saved for this submission (from an earlier review): shown instead of reading again. */
  alreadyExtracted: DraftQuestion[] | null;
}) {
  const router = useRouter();
  const [items, setItems] = useState<DraftQuestion[] | null>(alreadyExtracted);
  const [status, setStatus] = useState(alreadyExtracted ? "" : "Reading the teacher's file…");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"" | "returned" | "rejected">("");
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (alreadyExtracted || !paperUrl) return;
    let stop = false;
    (async () => {
      try {
        const read = async (url: string) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error("the file could not be opened (reload the page)");
          return fileLines(await res.arrayBuffer(), docKind(new URL(url).pathname), (m) => !stop && setStatus(m));
        };
        const paper = await read(paperUrl);
        const scheme = schemeUrl ? await read(schemeUrl).catch(() => []) : [];
        if (stop) return;
        const qs = questionsFrom(paper, scheme).filter((q) => q.prompt.trim());
        setItems(qs);
        setStatus(qs.length ? "" : "No questions could be found in this file. Return it and ask the teacher to number the questions 1, 2, 3…");
      } catch (e) {
        if (!stop) setStatus(`Could not read the file: ${(e as Error).message}. You can return it to the teacher.`);
      }
    })();
    return () => {
      stop = true;
    };
  }, [alreadyExtracted, paperUrl, schemeUrl]);

  const answerable = (items ?? []).filter((q) => q.qtype !== "heading");
  const missing = answerable.filter((q) => !q.is_drawing && !(q.scheme ?? "").trim());

  async function approve() {
    if (!items) return;
    setBusy(true);
    setMsg("");
    const r = await approveSimple({ id, items: items.map((q) => ({ ...q, include: true })) });
    if (r.error) {
      setMsg(r.error);
      setBusy(false);
      return;
    }
    router.push(`/admin/zec/exams/${r.examId}?from=submission`);
  }

  async function sendBack() {
    setBusy(true);
    const f = new FormData();
    f.set("id", id);
    f.set("decision", mode);
    f.set("comment", comment);
    const r = await returnSubmission(undefined, f);
    setBusy(false);
    setMsg(r?.error ?? r?.ok ?? "");
    if (r?.ok) router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      {status && <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-950">{status}</p>}

      {items && items.length > 0 && (
        <>
          <section className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
            <h2 className="text-lg font-bold">1. Questions learners will see ({answerable.length})</h2>
            <ol className="mt-3 flex flex-col gap-3 text-sm">
              {items.map((q) => (
                <li key={q.key} style={{ marginLeft: q.parentKey ? 16 : 0 }}>
                  <strong>{q.label}</strong> {q.prompt}
                  {q.qtype !== "heading" && !q.is_drawing && <span className="text-foreground/60"> [{q.marks || 1} mark{(q.marks || 1) === 1 ? "" : "s"}]</span>}
                  {q.is_drawing && <span className="text-amber-800"> (drawing, done on paper)</span>}
                  {q.options.length > 0 && (
                    <ul className="ml-4 mt-1">
                      {q.options.map((o, i) => (
                        <li key={i}>
                          {String.fromCharCode(65 + i)}. {o}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-2xl border-2 border-green-300 bg-green-50 p-4 text-green-950 dark:bg-green-950/30 dark:text-green-100">
            <h2 className="text-lg font-bold">2. Marking scheme (only you see this)</h2>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {answerable
                .filter((q) => !q.is_drawing)
                .map((q) => (
                  <li key={q.key}>
                    <strong>{q.label}:</strong>{" "}
                    {(q.scheme ?? "").trim() ? <span className="whitespace-pre-line">{q.scheme}</span> : <span className="font-semibold text-red-700">no answer given</span>}
                  </li>
                ))}
            </ul>
            {missing.length > 0 && (
              <p className="mt-3 text-sm font-semibold text-red-700">
                {missing.length} question(s) have no answer. Choice questions without an answer cannot be approved: return the paper to the teacher.
              </p>
            )}
          </section>
        </>
      )}

      <section className="flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
        <h2 className="text-lg font-bold">3. Your decision</h2>
        <button disabled={busy || !items?.length} onClick={() => void approve()} className="rounded-full bg-green-700 px-6 py-3 text-base font-semibold text-white disabled:opacity-50">
          {busy && !mode ? "Approving…" : "✅ Approve (next: publish)"}
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button disabled={busy} onClick={() => setMode("returned")} className={`rounded-full border px-4 py-2.5 font-semibold ${mode === "returned" ? "border-amber-500 bg-amber-100 text-amber-950" : "border-black/20 dark:border-white/20"}`}>
            ↩️ Return
          </button>
          <button disabled={busy} onClick={() => setMode("rejected")} className={`rounded-full border px-4 py-2.5 font-semibold ${mode === "rejected" ? "border-red-500 bg-red-100 text-red-900" : "border-black/20 dark:border-white/20"}`}>
            ❌ Reject
          </button>
        </div>
        {mode && (
          <div className="flex flex-col gap-2">
            <label className="text-sm font-semibold">
              {mode === "returned" ? "What should the teacher correct?" : "Why is it rejected?"}
              <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 dark:border-white/15 dark:bg-zinc-900" />
            </label>
            <button disabled={busy || comment.trim().length < 3} onClick={() => void sendBack()} className="rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white disabled:opacity-50">
              Send to the teacher
            </button>
          </div>
        )}
        {msg && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">{msg}</p>}
      </section>
    </div>
  );
}
