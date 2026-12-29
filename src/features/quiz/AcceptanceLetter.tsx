import type { CSSProperties } from "react";
import { qrMatrix } from "@/features/quiz/qr";
import { QUIZ_NAME, quizDate, quizNumber } from "@/features/quiz/shared";
import type { QuizSchool } from "@/server/quiz";

// The acceptance letter a head prints, signs and stamps. Always one A4 page (794 x 1123 px)
// on the ZIVARUKAH VENTURES letterhead, black on white in light and dark mode.

const NAVY = "#0b1f5c";
const cell: CSSProperties = { border: "1px solid #333", padding: "5px 8px", textAlign: "left" };
const line: CSSProperties = { borderBottom: "1px solid #333", display: "inline-block" };

function Qr({ text }: { text: string }) {
  const m = qrMatrix(text);
  const path = m.flatMap((r, y) => r.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  return (
    <svg viewBox={`0 0 ${m.length + 8} ${m.length + 8}`} width="118" height="118" shapeRendering="crispEdges" role="img" aria-label="QR code to check this letter">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

export function AcceptanceLetter({ school, url }: { school: QuizSchool; url: string }) {
  return (
    <div style={{ position: "relative", width: 794, height: 1122, overflow: "hidden", background: "#fff", color: "#111", fontFamily: "Arial, Helvetica, sans-serif", fontSize: 14.5, lineHeight: 1.45 }}>
      {/* A plain image, not a CSS background: browsers leave backgrounds out when printing. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/branding/arukah/zivarukah-letterhead.jpg" alt="ZIVARUKAH VENTURES letterhead" width={794} height={1122} style={{ position: "absolute", inset: 0, width: 794, height: 1122, maxWidth: "none" }} />
      <div style={{ position: "absolute", left: 78, right: 78, top: 330 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <b>No: {quizNumber(school.seq)}</b>
          <span>Registered online: {quizDate(school.created_at)}</span>
        </div>
        <h1 style={{ margin: "10px 0 2px", textAlign: "center", fontSize: 20, fontWeight: 700, color: NAVY }}>SCHOOL ACCEPTANCE LETTER</h1>
        <p style={{ margin: 0, textAlign: "center", fontWeight: 700 }}>{QUIZ_NAME}</p>
        <p style={{ margin: "12px 0" }}>
          <b>{school.school_name}</b>, {school.town}
          {school.landmark ? ` (${school.landmark})` : ""}, accepts the invitation of ZIVARUKAH VENTURES to take part in this event. These learners will represent our school:
        </p>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ color: NAVY }}>
              <th style={{ ...cell, width: 110 }}>Team</th>
              <th style={cell}>Full name</th>
              <th style={{ ...cell, width: 90 }}>Class</th>
            </tr>
          </thead>
          <tbody>
            {school.learners.map((l) => (
              <tr key={l.role}>
                <td style={cell}>{l.role}</td>
                <td style={cell}>{l.name}</td>
                <td style={cell}>{l.class_level}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ margin: "12px 0 0" }}>
          <b>Accompanying teacher:</b> {school.teacher_name}, {school.teacher_phone}
        </p>
        <p style={{ margin: "10px 0 0" }}>We confirm that written consent has been obtained from the parent or guardian of each learner, including for event photos and videos, and for a photo medal if our team wins.</p>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 16 }}>
          <div>
            <p style={{ margin: "0 0 18px" }}>
              <b>Headteacher:</b> {school.head_name}, {school.head_phone}
            </p>
            <p style={{ margin: "0 0 18px" }}>
              Signature and stamp: <span style={{ ...line, width: 240 }} />
            </p>
            <p style={{ margin: 0 }}>
              Date: <span style={{ ...line, width: 160 }} />
            </p>
          </div>
          <div style={{ textAlign: "center", fontSize: 11 }}>
            <Qr text={url} />
            <div>Scan to check this letter</div>
          </div>
        </div>
      </div>
    </div>
  );
}
