import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";

// A question paper as a PDF with the ZEC header and a large "ZEC" watermark on every page.
// Every page also carries who downloaded it (teacher ID) and when, as a deterrent against leaks.

const NAVY = rgb(0.043, 0.239, 0.569);
const GOLD = rgb(0.949, 0.718, 0.02);
const clean = (s: string) =>
  s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");

export type PaperQ = { label: string | null; prompt: string; options: string[]; marks: number; scheme?: string; note?: string; indent?: boolean; heading?: boolean };

export async function questionPaperPdf(opts: { title: string; subtitle: string; questions: PaperQ[]; stamp: string }) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo: Awaited<ReturnType<PDFDocument["embedJpg"]>> | null = null;
  try {
    logo = await doc.embedJpg(await readFile(join(process.cwd(), "public/branding/ziva/ziva-logo.jpg")));
  } catch {
    logo = null;
  }
  const W = 595;
  const H = 842;
  const M = 44;
  let page: PDFPage = doc.addPage([W, H]);
  let y = 0;

  const decorate = (p: PDFPage) => {
    // Big diagonal watermark behind the text.
    p.drawText("ZEC", { x: 120, y: 260, size: 200, font: bold, color: NAVY, opacity: 0.07, rotate: degrees(35) });
    p.drawText("ZIVA EXAMINATION CONSULT", { x: 95, y: 200, size: 26, font: bold, color: NAVY, opacity: 0.07, rotate: degrees(35) });
    p.drawRectangle({ x: 0, y: H - 70, width: W, height: 70, color: NAVY });
    p.drawRectangle({ x: 0, y: H - 74, width: W, height: 4, color: GOLD });
    if (logo) p.drawImage(logo, { x: M, y: H - 62, width: 46, height: 46 * (logo.height / logo.width) });
    p.drawText("ZIVA EXAMINATION CONSULT (ZEC)", { x: M + 58, y: H - 36, size: 14, font: bold, color: rgb(1, 1, 1) });
    p.drawText("Confidential ZEC material. Do not copy or share.", { x: M + 58, y: H - 52, size: 8.5, font, color: rgb(0.9, 0.9, 0.9) });
    p.drawText(clean(opts.stamp), { x: M, y: 22, size: 7.5, font, color: rgb(0.4, 0.4, 0.4) });
    p.drawText("ZEC", { x: W - M - 22, y: 22, size: 9, font: bold, color: NAVY });
  };
  const newPage = () => {
    page = doc.addPage([W, H]);
    decorate(page);
    y = H - 100;
  };
  decorate(page);
  y = H - 100;

  const wrap = (s: string, f: PDFFont, size: number, width: number): string[] => {
    const out: string[] = [];
    for (const para of clean(s).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const t = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(t, size) <= width) line = t;
        else {
          if (line) out.push(line);
          line = word;
        }
      }
      out.push(line);
    }
    return out;
  };
  const write = (s: string, size: number, f: PDFFont, x: number, color = rgb(0.1, 0.1, 0.1)) => {
    for (const line of wrap(s, f, size, W - M - x)) {
      if (y < M + 30) newPage();
      page.drawText(line, { x, y, size, font: f, color });
      y -= size + 4;
    }
  };

  write(opts.title, 15, bold, M, NAVY);
  write(opts.subtitle, 9.5, font, M, rgb(0.35, 0.35, 0.35));
  y -= 8;
  for (const q of opts.questions) {
    const x = M + (q.indent ? 18 : 0);
    if (y < M + 80) newPage();
    if (q.heading) {
      write(`${q.label ? `${q.label}. ` : ""}${q.prompt}`, 10.5, bold, x);
      y -= 4;
      continue;
    }
    write(`${q.label ? `${q.label}. ` : ""}${q.prompt}${q.marks ? `  [${q.marks} mark${q.marks === 1 ? "" : "s"}]` : ""}`, 10.5, font, x);
    q.options.forEach((o, i) => write(`${String.fromCharCode(65 + i)}. ${o}`, 10, font, x + 16));
    if (q.note) write(q.note, 8.5, font, x + 16, rgb(0.45, 0.45, 0.45));
    if (q.scheme) write(`Marking scheme: ${q.scheme}`, 9, font, x + 16, rgb(0.05, 0.4, 0.15));
    y -= 8;
  }
  return Buffer.from(await doc.save());
}

/** Replaces school names with "ZIVA EXAMINATION CONSULT" (longest first), so a school's paper is presented as a ZEC paper. */
export function zecName(text: string, schools: string[]): string {
  let out = text;
  const names = [...new Set(schools.map((s) => s.trim()).filter((s) => s.length >= 4))].sort((a, b) => b.length - a.length);
  for (const n of names) {
    const re = new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"), "gi");
    out = out.replace(re, "ZIVA EXAMINATION CONSULT");
  }
  return out;
}
