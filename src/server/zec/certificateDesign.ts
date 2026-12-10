import "server-only";
// The ZEC certificate design (owner's navy-and-gold style). Pure drawing: no database access, so it can be
// tested on its own. Every detail is printed by the system; nothing is filled in by hand.
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";

export type CertData = {
  certNo: string;
  name: string;
  zivaId: string;
  school: string;
  className: string;
  periodTitle: string;
  level: "gold" | "silver" | "bronze";
  issued: string;
  statsLine: string;
  director: string;
  logoJpg?: Uint8Array | null;
};

const NAVY = rgb(0.04, 0.16, 0.42);
const NAVY_DARK = rgb(0.02, 0.09, 0.27);
const GOLD = rgb(0.86, 0.66, 0.12);
const GOLD_LIGHT = rgb(0.98, 0.86, 0.45);
const CREAM = rgb(1, 0.985, 0.94);
const INK = rgb(0.1, 0.12, 0.2);
const MEDAL: Record<CertData["level"], { face: RGB; rim: RGB; label: string }> = {
  gold: { face: rgb(0.95, 0.76, 0.2), rim: rgb(0.72, 0.53, 0.05), label: "GOLD" },
  silver: { face: rgb(0.82, 0.84, 0.88), rim: rgb(0.55, 0.58, 0.63), label: "SILVER" },
  bronze: { face: rgb(0.86, 0.58, 0.33), rim: rgb(0.6, 0.36, 0.16), label: "BRONZE" },
};

const clean = (s: string) =>
  s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/•/g, "-").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");

function starPath(cx: number, cy: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)} ${(-(cy + rr * Math.sin(a))).toFixed(2)}`);
  }
  return `M ${pts.join(" L ")} Z`;
}

export async function drawCertificate(d: CertData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`ZEC Certificate ${d.certNo}`);
  doc.setAuthor("ZIVA EXAMINATION CONSULT (ZEC)");
  const W = 842;
  const H = 595;
  const p: PDFPage = doc.addPage([W, H]);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const sansB = await doc.embedFont(StandardFonts.HelveticaBold);
  const serifB = await doc.embedFont(StandardFonts.TimesRomanBold);
  const serifI = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const serifBI = await doc.embedFont(StandardFonts.TimesRomanBoldItalic);

  const width = (t: string, f: PDFFont, s: number) => f.widthOfTextAtSize(clean(t), s);
  const centre = (t: string, y: number, size: number, f: PDFFont, color: RGB = INK, cx = W / 2) =>
    p.drawText(clean(t), { x: cx - width(t, f, size) / 2, y, size, font: f, color });
  // Shrinks text until it fits a width.
  const fit = (t: string, f: PDFFont, size: number, max: number) => {
    let s = size;
    while (s > 8 && width(t, f, s) > max) s -= 0.5;
    return s;
  };
  const star = (cx: number, cy: number, r: number, color: RGB = GOLD) => p.drawSvgPath(starPath(cx, cy, r), { x: 0, y: 0, color });
  const rule = (y: number, half: number) => {
    p.drawLine({ start: { x: W / 2 - half, y }, end: { x: W / 2 - 14, y }, thickness: 1.4, color: GOLD });
    p.drawLine({ start: { x: W / 2 + 14, y }, end: { x: W / 2 + half, y }, thickness: 1.4, color: GOLD });
    star(W / 2, y, 8);
  };
  // A small laurel branch: a curved stem with leaves pointing outwards.
  const laurel = (cx: number, cy: number, side: 1 | -1) => {
    const r = 30;
    for (let i = 0; i < 6; i++) {
      const deg = -55 + i * 22;
      const a = (deg * Math.PI) / 180;
      const x = cx + side * r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      p.drawEllipse({ x: x + side * 5, y, xScale: 6.5, yScale: 2.6, color: GOLD, rotate: degrees(side * (deg + 35)) });
    }
    p.drawSvgPath(`M ${cx + side * r * Math.cos(-1)} ${-(cy + r * Math.sin(-1))} Q ${cx + side * (r + 10)} ${-cy} ${cx + side * r * Math.cos(0.95)} ${-(cy + r * Math.sin(0.95))}`, {
      borderColor: GOLD,
      borderWidth: 1.6,
    });
  };

  // Background, frame and corners.
  p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: NAVY_DARK });
  p.drawRectangle({ x: 14, y: 14, width: W - 28, height: H - 28, color: GOLD });
  p.drawRectangle({ x: 20, y: 20, width: W - 40, height: H - 40, color: CREAM });
  p.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: GOLD, borderWidth: 1.2 });
  for (const [x, y, sx, sy] of [
    [20, H - 20, 1, -1],
    [W - 20, H - 20, -1, -1],
    [20, 20, 1, 1],
    [W - 20, 20, -1, 1],
  ] as const) {
    p.drawSvgPath(`M 0 0 L ${sx * 70} 0 L 0 ${-sy * 70} Z`, { x, y, color: NAVY });
    p.drawSvgPath(`M ${sx * 70} 0 L ${sx * 78} 0 L 0 ${-sy * 78} L 0 ${-sy * 70} Z`, { x, y, color: GOLD });
  }
  // Faint "ZEC" watermark.
  p.drawText("ZEC", { x: W / 2 - 205, y: 150, size: 230, font: sansB, color: NAVY, opacity: 0.04 });

  // Header.
  if (d.logoJpg) {
    try {
      const logo = await doc.embedJpg(d.logoJpg);
      const lw = 78;
      p.drawImage(logo, { x: 62, y: H - 62 - lw * (logo.height / logo.width) + 8, width: lw, height: lw * (logo.height / logo.width) });
    } catch {
      /* logo optional */
    }
  }
  centre("ZIVA EXAMINATION CONSULT (ZEC)", H - 78, 27, serifB, NAVY);
  centre("...Learn, Practise, Excel.", H - 100, 15, serifBI, NAVY);
  rule(H - 116, 140);

  // Title banner.
  const bw = 430;
  const bh = 40;
  const by = H - 170;
  p.drawRectangle({ x: W / 2 - bw / 2 - 3, y: by - 3, width: bw + 6, height: bh + 6, color: GOLD });
  p.drawRectangle({ x: W / 2 - bw / 2, y: by, width: bw, height: bh, color: NAVY });
  centre("CERTIFICATE OF CONSISTENCY", by + 12, 22, serifB, GOLD_LIGHT);
  laurel(W / 2 - bw / 2 - 30, by + 20, -1);
  laurel(W / 2 + bw / 2 + 30, by + 20, 1);

  // Medal (level) on the right.
  const m = MEDAL[d.level];
  const mx = W - 120;
  const my = H - 118;
  p.drawSvgPath(`M ${mx - 26} ${-(my - 30)} L ${mx - 40} ${-(my - 95)} L ${mx - 22} ${-(my - 84)} L ${mx - 10} ${-(my - 100)} L ${mx} ${-(my - 34)} Z`, { color: NAVY });
  p.drawSvgPath(`M ${mx + 26} ${-(my - 30)} L ${mx + 40} ${-(my - 95)} L ${mx + 22} ${-(my - 84)} L ${mx + 10} ${-(my - 100)} L ${mx} ${-(my - 34)} Z`, { color: NAVY });
  p.drawCircle({ x: mx, y: my, size: 50, color: m.rim });
  p.drawCircle({ x: mx, y: my, size: 44, color: m.face });
  p.drawCircle({ x: mx, y: my, size: 38, borderColor: m.rim, borderWidth: 1 });
  centre("ZEC", my + 10, 20, serifB, NAVY, mx);
  centre(m.label, my - 6, 11, sansB, NAVY, mx);
  centre("AWARD", my - 19, 8, sansB, NAVY, mx);

  // Body.
  centre("This is to certify that", H - 205, 17, serifBI, NAVY);
  const nw = 520;
  p.drawRectangle({ x: W / 2 - nw / 2, y: H - 262, width: nw, height: 46, color: rgb(1, 0.97, 0.85), borderColor: GOLD, borderWidth: 1.5 });
  const ns = fit(d.name, serifB, 30, nw - 30);
  centre(d.name, H - 251, ns, serifB, NAVY);
  laurel(W / 2 - nw / 2 - 24, H - 239, -1);
  laurel(W / 2 + nw / 2 + 24, H - 239, 1);
  const who = `ZEC ID ${d.zivaId}  |  ${d.school}${d.className ? `  |  ${d.className}` : ""}`;
  centre(who, H - 282, fit(who, sansB, 11.5, 600), sansB, INK);

  const l1 = "has shown consistent effort in the ZIVA EXAMINATION CONSULT (ZEC)";
  const l2 = `online examinations and practice during ${d.periodTitle}.`;
  centre(l1, H - 310, fit(l1, serifI, 15, 640), serifI, NAVY);
  centre(l2, H - 330, fit(l2, serifI, 15, 640), serifI, NAVY);
  centre(d.statsLine, H - 350, fit(d.statsLine, sans, 11, 620), sans, INK);
  centre("Keep up the good work!", H - 378, 18, serifBI, NAVY);
  rule(H - 393, 120);

  // Bottom row: period, signature line, certificate number.
  const boxY = 92;
  const box = (x: number, w: number, label: string, value: string) => {
    p.drawText(clean(label), { x, y: boxY + 40, size: 10, font: serifBI, color: NAVY });
    p.drawRectangle({ x, y: boxY, width: w, height: 32, color: rgb(1, 0.97, 0.85), borderColor: GOLD, borderWidth: 1.5 });
    const vs = fit(value, sansB, 11, w - 16);
    p.drawText(clean(value), { x: x + (w - width(value, sansB, vs)) / 2, y: boxY + 11, size: vs, font: sansB, color: NAVY });
  };
  box(62, 200, "Award period", d.periodTitle);
  box(W - 262, 200, "Certificate number", d.certNo);
  p.drawLine({ start: { x: W / 2 - 120, y: boxY + 28 }, end: { x: W / 2 + 120, y: boxY + 28 }, thickness: 1, color: NAVY });
  centre(d.director, boxY + 12, 13, serifB, NAVY);
  centre("Director, ZIVA EXAMINATION CONSULT", boxY - 2, 10.5, serifI, NAVY);
  centre(`Issued ${d.issued}`, boxY - 15, 9, sans, INK);
  p.drawText("Check this certificate at zivarukah.com/zec/verify", { x: W - 262, y: boxY - 13, size: 8.5, font: sansB, color: NAVY });

  // Footer band.
  p.drawRectangle({ x: 20, y: 20, width: W - 40, height: 40, color: NAVY });
  p.drawLine({ start: { x: 20, y: 60 }, end: { x: W - 20, y: 60 }, thickness: 2, color: GOLD });
  centre("Learn Today  -  Excel Tomorrow", 34, 17, serifBI, GOLD_LIGHT);
  centre(
    "ZEC is a private examination-practice service of ZIVARUKAH VENTURES. This is a ZEC certificate of consistency, not a GES, NaCCA or WAEC certificate.",
    66,
    7,
    sans,
    rgb(0.35, 0.35, 0.4),
  );
  return doc.save();
}
