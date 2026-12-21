// Turns the owner's typed questions into an online task (shared by the admin form and its preview).
//
//   Q: What is 3/4 + 1/8?
//   A) 4/12
//   B) 7/8 *            ← the star marks the right choice
//   Q: Write the plural of "child".
//   = children | childrens   ← short answer: any of these is right (capitals and spaces ignored)
//   Q: Explain why 2/4 = 1/2. [2]   ← no choices and no "=" line: a written answer you mark; [2] = 2 marks

export type ParsedQuestion = { q: string; kind: "choice" | "short" | "written"; options: string[]; answer: string; marks: number };

export function parseQuestions(text: string): { questions: ParsedQuestion[]; problems: string[] } {
  const questions: ParsedQuestion[] = [];
  const problems: string[] = [];
  let cur: { q: string[]; options: string[]; correct: string; short: string; marks: number } | null = null;

  const finish = () => {
    if (!cur) return;
    const n = questions.length + 1;
    const q = cur.q.join("\n").trim();
    if (!q) problems.push(`Question ${n} has no text.`);
    if (cur.options.length) {
      if (cur.options.length < 2) problems.push(`Question ${n} needs at least two choices.`);
      if (!cur.correct) problems.push(`Question ${n}: put a * after the right choice.`);
      questions.push({ q, kind: "choice", options: cur.options, answer: cur.correct, marks: cur.marks });
    } else if (cur.short) {
      questions.push({ q, kind: "short", options: [], answer: cur.short, marks: cur.marks });
    } else {
      questions.push({ q, kind: "written", options: [], answer: "", marks: cur.marks });
    }
    cur = null;
  };

  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const qm = line.match(/^(?:q|question)\s*\d*\s*[:.)-]\s*(.*)$/i);
    if (qm) {
      finish();
      let body = qm[1];
      let marks = 1;
      const mm = body.match(/\[(\d{1,2})\]\s*$/);
      if (mm) {
        marks = Math.max(1, Number(mm[1]));
        body = body.slice(0, mm.index).trim();
      }
      cur = { q: [body], options: [], correct: "", short: "", marks };
      continue;
    }
    if (!cur) {
      problems.push(`Start each question with "Q:" (found: "${line.slice(0, 40)}").`);
      continue;
    }
    const om = line.match(/^([a-h])\s*[).:]\s*(.+)$/i);
    if (om && !cur.short) {
      let opt = om[2].trim();
      const star = /\*\s*$/.test(opt);
      opt = opt.replace(/\*\s*$/, "").trim();
      cur.options.push(opt);
      if (star) cur.correct = opt;
      continue;
    }
    const am = line.match(/^=\s*(.+)$/);
    if (am) {
      cur.short = am[1]
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean)
        .join("|");
      continue;
    }
    if (cur.options.length === 0) cur.q.push(line);
    else problems.push(`Question ${questions.length + 1}: "${line.slice(0, 40)}" isn't a choice (start choices with A), B), C)…).`);
  }
  finish();
  if (!questions.length) problems.push("No questions found. Start each question with \"Q:\".");
  return { questions: questions.slice(0, 60), problems };
}
