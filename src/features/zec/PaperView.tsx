"use client";

type Q = { label: string | null; prompt: string; options: string[]; marks: number; scheme?: string; note?: string; indent?: boolean; heading?: boolean };

/**
 * A ZEC paper on screen with the ZEC watermark (and the teacher's ID) across it.
 * Locked papers (not yet written by learners) cannot be selected, copied or printed, and have no answers.
 */
export function PaperView({ title, subtitle, instructions, questions, locked, teacherNo, download }: { title: string; subtitle: string; instructions: string; questions: Q[]; locked: boolean; teacherNo: string; download: string | null }) {
  const mark = `ZEC · ${teacherNo}`;
  const bg = `url("data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='260' height='180'><text x='10' y='110' transform='rotate(-30 130 90)' font-family='Arial' font-weight='700' font-size='30' fill='rgba(11,61,145,0.10)'>${mark.replace(/[<&>]/g, "")}</text></svg>`,
  )}")`;
  const stop = (e: React.SyntheticEvent) => {
    if (locked) e.preventDefault();
  };
  return (
    <article
      onCopy={stop}
      onCut={stop}
      onContextMenu={stop}
      className={`relative rounded-2xl border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-zinc-900 ${locked ? "select-none print:hidden" : ""}`}
      style={{ backgroundImage: bg }}
    >
      <header className="mb-3 rounded-xl bg-[#0b3d91] px-4 py-3 text-white">
        <p className="text-xs font-semibold tracking-wide opacity-90">ZIVA EXAMINATION CONSULT (ZEC)</p>
        <h1 className="text-lg font-bold">{title}</h1>
        <p className="text-xs opacity-90">{subtitle}</p>
      </header>
      {locked ? (
        <p className="mb-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-950">
          🔒 Not yet written by learners: read only. Answers are hidden, and copying, printing and downloading are not allowed until the paper has been written.
        </p>
      ) : (
        download && (
          <a href={download} className="mb-3 inline-block rounded-full bg-[#0b3d91] px-4 py-2 text-sm font-semibold text-white">
            ⬇️ Download PDF (ZEC watermark)
          </a>
        )
      )}
      {instructions && <p className="mb-3 whitespace-pre-line rounded-lg bg-black/5 p-2 text-sm dark:bg-white/5">{instructions}</p>}
      {!questions.length && <p className="text-sm text-foreground/70">No questions yet.</p>}
      <ol className="flex flex-col gap-3 text-sm">
        {questions.map((q, i) => (
          <li key={i} style={{ marginLeft: q.indent ? 16 : 0 }}>
            <p className={`whitespace-pre-line ${q.heading ? "font-semibold" : ""}`}>
              {q.label && <strong>{q.label}. </strong>}
              {q.prompt}
              {q.marks > 0 && <span className="text-foreground/60"> [{q.marks}]</span>}
            </p>
            {q.options.length > 0 && (
              <ul className="ml-5">
                {q.options.map((o, j) => (
                  <li key={j}>
                    {String.fromCharCode(65 + j)}. {o}
                  </li>
                ))}
              </ul>
            )}
            {q.note && <p className="text-xs text-foreground/60">{q.note}</p>}
            {q.scheme && <p className="mt-1 whitespace-pre-line text-xs text-green-900 dark:text-green-300">Marking scheme: {q.scheme}</p>}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-center text-xs font-bold text-[#0b3d91]">ZEC · ZIVA EXAMINATION CONSULT · {teacherNo}</p>
    </article>
  );
}
