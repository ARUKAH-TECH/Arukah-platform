// Disassembles tables in question papers and marking schemes (owner, 12 Dec 2026).
// Teachers often post answers or questions in a table, e.g.
//   | No. | Answer | Marks |        | 1 | 2 | 3 | 4 |        1.B  2.A  3.C  4.D
//   | 1   | B      | 1     |        | B | A | C | D |
// The importer reads numbered lines ("1. B"), so every table is turned into one line per question.

/** A Word table (cells as text, row by row) to numbered lines. */
export function tableToLines(rows: string[][]): string[] {
  const clean = rows.map((r) => r.map((c) => c.replace(/\s+/g, " ").trim())).filter((r) => r.some(Boolean));
  if (!clean.length) return [];
  const isNum = (c: string) => /^(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*[.):]?$/i.test(c);
  const num = (c: string) => c.replace(/\D+/g, "");

  // Header row: words only (No., Question, Answer, Marks …). Remember which column holds marks.
  let marksCol = -1;
  let body = clean;
  const head = clean[0];
  if (head.every((c) => !c || isHeaderWord(c) || /^\(?[A-F]\)?\.?$/.test(c)) && head.some((c) => c && isHeaderWord(c))) {
    marksCol = head.findIndex((c) => /mark/i.test(c));
    body = clean.slice(1);
  }

  // Grid key: a row of numbers with a row of answers under it (possibly repeated).
  const out: string[] = [];
  let usedGrid = false;
  for (let i = 0; i + 1 < body.length; i++) {
    const a = body[i].filter(Boolean);
    const b = body[i + 1].filter(Boolean);
    if (a.length >= 2 && a.every(isNum) && b.length === a.length && !b.some(isNum)) {
      a.forEach((n, k) => out.push(`${num(n)}. ${b[k]}`));
      usedGrid = true;
      i++;
    }
  }
  if (usedGrid) return out;

  // Column key: a column of numbers next to a column of answers.
  const numCol = body.length && body.filter((r) => isNum(r[0] ?? "")).length >= Math.ceil(body.length / 2) ? 0 : -1;
  if (numCol === 0 && body[0].length >= 2) {
    for (const r of body) {
      if (!isNum(r[0])) {
        // A row without a number continues the previous one (or is a sub-heading).
        const rest = r.filter(Boolean).join(" ");
        if (rest && out.length) out[out.length - 1] = out[out.length - 1].replace(/(\s\(\d+(?:\.\d)? marks?\))?$/, (m) => ` ${rest}${m}`);
        else if (rest) out.push(rest);
        continue;
      }
      const markCell = marksCol > 0 && /^\d{1,2}(?:\.\d)?$/.test(r[marksCol] ?? "") ? r[marksCol] : "";
      const text = r.slice(1).filter((c, k) => c && !(markCell && k + 1 === marksCol));
      // Options in their own cells (A. …, B. …) go on their own lines.
      const opts = text.filter((c) => OPT_CELL.test(c));
      const main = text.filter((c) => !OPT_CELL.test(c));
      out.push(`${num(r[0])}. ${main.join(" ")}${markCell ? ` (${markCell} mark${markCell === "1" ? "" : "s"})` : ""}`.trim());
      out.push(...opts);
    }
    return out;
  }

  // Any other table (e.g. a row of options A–D): each cell on its own line, options split out.
  for (const r of body) for (const c of r) if (c) out.push(...splitOptionCell(c));
  return out;
}

const OPT_CELL = /^\(?[A-F]\)?[.)]\s+\S/;
const HEADER = /^(?:s\/?n|no\.?|num(?:ber)?|q(?:\.|uestions?)?|qn|items?|answers?|ans\.?|keys?|correct(?:\s+answer)?|options?|marks?|marking(?:\s+(?:points?|scheme|guide))?|points?|scores?|remarks?|solutions?|explanations?|topics?|questions?\s*(?:no\.?|number)?)$/i;
function isHeaderWord(c: string) {
  return HEADER.test(c.trim()) || c.trim().split(/\s*[/&,]\s*|\s+/).every((w) => HEADER.test(w));
}

/** "A. red B. blue C. green" in one cell → one line per option. */
function splitOptionCell(c: string): string[] {
  const parts = c.split(/\s+(?=\(?[A-F][.)]\s)/);
  return parts.length > 1 && parts.every((p) => OPT_CELL.test(p) || p === parts[0]) ? parts : [c];
}

/**
 * Tables that arrive as plain lines (PDF text, scanned pages, older Word reading):
 *  - "1. B 2. A 3. C" or "1B 2A 3C" on one line → one line each
 *  - a line of numbers "1 2 3 4 5" followed by a line of answers "B A C B A" → paired
 *  - a number alone on a line followed by its answer ("1" then "B") → "1. B"
 *  - header lines like "No. Answer Marks" are dropped
 */
export function untable(lines: string[]): string[] {
  const out: string[] = [];
  const ANS = "(?:[A-Fa-f]|True|False|T|F)";
  const PAIRS = new RegExp(`^(?:\\s*\\d{1,3}\\s*[.):\\-]?\\s*${ANS}\\b[.,;]?\\s*){2,}$`, "i");
  const PAIR = new RegExp(`(\\d{1,3})\\s*[.):\\-]?\\s*(${ANS})\\b`, "gi");
  const NUMS = /^(?:\d{1,3}\s*[.)]?\s+){2,}\d{1,3}\s*[.)]?$/;
  const LETTERS = new RegExp(`^(?:${ANS}\\s+)+${ANS}$`, "i");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    // A table's header line ("No. Answer Marks", "S/N | Answer"): has a number word, and nothing but header words.
    const words = l.split(/\s+/).map((w) => w.replace(/[|:]/g, "")).filter(Boolean);
    if (words.length > 1 && words.every((w) => isHeaderWord(w)) && words.some((w) => /^(?:s\/?n|no\.?|num(?:ber)?|q\.?|qn)$/i.test(w))) continue;
    if (PAIRS.test(l)) {
      for (const m of l.matchAll(PAIR)) out.push(`${m[1]}. ${m[2].toUpperCase()}`);
      continue;
    }
    if (NUMS.test(l) && LETTERS.test(lines[i + 1]?.trim() ?? "")) {
      const ns = l.match(/\d{1,3}/g)!;
      const as = lines[i + 1].trim().split(/\s+/);
      if (ns.length === as.length) {
        ns.forEach((n, k) => out.push(`${n}. ${as[k].toUpperCase()}`));
        i++;
        continue;
      }
    }
    if (/^(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*[.):]?$/i.test(l)) {
      const next = lines[i + 1]?.trim() ?? "";
      if (next && !/^\d{1,3}\s*[.):]?(\s|$)/.test(next) && !/^\(?[a-z]{1,4}\)\s/.test(next)) {
        out.push(`${l.replace(/\D+/g, "")}. ${next}`);
        i++;
        continue;
      }
    }
    out.push(l);
  }
  return out;
}
