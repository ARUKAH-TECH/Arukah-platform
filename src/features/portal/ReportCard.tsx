import type { CSSProperties } from "react";
import { cedis, gradeFor, GRADES, niceDate, type PortalStudent } from "@/server/portal/core";
import type { Report } from "@/server/portal/data";

// The classic terminal report (owner approved the classic design, 21 Dec 2026):
// ZIVA logo colours (owner, 21 Dec 2026): white paper with a light blue tint, navy frame with gold lines and corner flourishes, the ZIVA crest,
// a maroon motto ribbon, a gold seal and a script signature. Always 794px wide (A4).

const NAVY = "#06306b";
const GOLD = "#d4a017";
const MAROON = "#0b4f9c"; // royal blue from the ZIVA logo (was maroon)
const LOGO = "/branding/ziva/ziva-logo.jpg";
const serif: CSSProperties = { fontFamily: 'var(--font-classic), "TeX Gyre Pagella", Georgia, "Times New Roman", serif' };

function Corner({ style }: { style: CSSProperties }) {
  return (
    <svg viewBox="0 0 90 90" width="74" height="74" style={{ position: "absolute", ...style }} aria-hidden="true">
      <g fill="none" stroke={GOLD} strokeWidth="1.6">
        <path d="M4 86 V30 Q4 4 30 4 H86" />
        <path d="M12 86 V34 Q12 12 34 12 H86" strokeWidth="0.8" />
        <path d="M20 60 Q20 20 60 20" />
        <circle cx="30" cy="30" r="6" fill={GOLD} stroke="none" />
        <circle cx="30" cy="30" r="10" strokeWidth="0.8" />
      </g>
    </svg>
  );
}

function Seal() {
  const teeth = Array.from({ length: 72 }, (_, i) => {
    const r = i % 2 === 0 ? 52 : 47;
    const a = (Math.PI * i) / 36;
    return `${(60 + r * Math.cos(a)).toFixed(1)},${(60 + r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 120 150" width="100" height="125" aria-hidden="true">
      <defs>
        <radialGradient id="sealg" cx=".4" cy=".35">
          <stop offset="0" stopColor="#f3d98a" />
          <stop offset=".6" stopColor="#c99a32" />
          <stop offset="1" stopColor="#8c6a1e" />
        </radialGradient>
      </defs>
      <path d="M38 95 L26 146 L42 136 L50 150 L58 100Z" fill={NAVY} />
      <path d="M82 95 L94 146 L78 136 L70 150 L62 100Z" fill={MAROON} />
      <polygon points={teeth} fill="url(#sealg)" />
      <circle cx="60" cy="60" r="42" fill="none" stroke="#7a5a14" strokeWidth="1.2" />
      <circle cx="60" cy="60" r="30" fill="none" stroke="#7a5a14" strokeWidth=".8" />
      <text x="60" y="58" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="14" fill="#5a420e">
        ZIVA
      </text>
      <text x="60" y="71" textAnchor="middle" fontFamily="Georgia, serif" fontSize="7" fill="#5a420e">
        EST. 2023
      </text>
      <text x="60" y="30" textAnchor="middle" fontFamily="Georgia, serif" fontSize="6.5" fill="#5a420e" letterSpacing="1">
        ★ SPECIAL CLASSES ★
      </text>
    </svg>
  );
}

function Ribbon() {
  return (
    <svg viewBox="0 0 360 40" width="300" height="34" aria-hidden="true" style={{ display: "block", margin: "4px auto 0" }}>
      <path d="M0 10 H30 L22 22 L30 34 H0 L8 22Z" fill="#073a7a" />
      <path d="M360 10 H330 L338 22 L330 34 H360 L352 22Z" fill="#073a7a" />
      <path d="M24 6 H336 V30 H24Z" fill={MAROON} />
      <rect x="24" y="8" width="312" height="20" fill="none" stroke={GOLD} strokeWidth=".8" />
      <text x="180" y="22.5" textAnchor="middle" fontFamily="Georgia, serif" fontStyle="italic" fontSize="12.5" fill="#fdf3d7" letterSpacing="1.5">
        Excellence our Hallmark
      </text>
    </svg>
  );
}

const th: CSSProperties = { ...serif, background: NAVY, color: "#fdf6e3", fontSize: 10, letterSpacing: 1, textTransform: "uppercase", padding: "6px 4px", borderRight: "1px solid #2c4a80", lineHeight: 1.25, fontWeight: 600 };
const td: CSSProperties = { padding: "6px 5px", textAlign: "center", borderBottom: "0.7px solid #c9d8ee", borderRight: "0.7px solid #dbe6f5", fontSize: 12.5 };
const legend: CSSProperties = { ...serif, position: "absolute", top: -9, left: 10, background: "#f4f8fd", padding: "0 6px", fontSize: 10.5, letterSpacing: 1.6, color: MAROON, textTransform: "uppercase", fontWeight: 700 };

export function ReportCard({ report, student, balance, materials = [] }: { report: Report; student: PortalStudent; balance: number; materials?: { item: string; quantity: string }[] }) {
  const rows = (report.subjects ?? []).filter((s) => s.subject);
  const totals = rows.map((s) => (s.class_score ?? 0) + (s.test_score ?? 0));
  const overall = totals.reduce((a, b) => a + b, 0);
  const average = rows.length ? overall / rows.length : 0;

  return (
    <div
      id="report-card"
      style={{
        width: 794,
        minHeight: 1123,
        position: "relative",
        color: "#1d1a16",
        fontFamily: 'Cardo, "Crimson Text", Georgia, serif',
        background: "radial-gradient(ellipse at 30% 20%, #ffffff 0, #f7faff 45%, #e8f0fb 100%)",
      }}
    >
      <div style={{ position: "absolute", inset: 14, border: `6px solid ${NAVY}` }} />
      <div style={{ position: "absolute", inset: 23, border: `1.5px solid ${GOLD}` }} />
      <div style={{ position: "absolute", inset: 44, border: `0.8px solid ${GOLD}` }} />
      <Corner style={{ top: 30, left: 30 }} />
      <Corner style={{ top: 30, right: 30, transform: "scaleX(-1)" }} />
      <Corner style={{ bottom: 30, left: 30, transform: "scaleY(-1)" }} />
      <Corner style={{ bottom: 30, right: 30, transform: "scale(-1,-1)" }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={LOGO} alt="" aria-hidden="true" style={{ position: "absolute", top: 360, left: "50%", width: 420, transform: "translateX(-50%)", opacity: 0.05 }} />

      <div style={{ position: "relative", padding: "58px 62px 56px" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ width: 88, height: 88, borderRadius: "50%", border: `2.5px solid ${GOLD}`, padding: 3, background: "#fff", boxShadow: `0 0 0 4px #f7faff, 0 0 0 5px ${NAVY}`, margin: "0 auto" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={LOGO} alt="ZIVA Special Classes crest" style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} />
          </div>
          <h1 style={{ ...serif, fontWeight: 700, color: NAVY, fontSize: 27, letterSpacing: 3, margin: "8px 0 0" }}>ZIVA ONLINE &amp; SPECIAL CLASSES</h1>
          <p style={{ ...serif, fontSize: 11.5, letterSpacing: 2.5, color: "#4a4033", margin: "2px 0" }}>A BRANCH OF ZIVARUKAH VENTURES</p>
          <Ribbon />
          <p style={{ fontSize: 11, color: "#5b5145", marginTop: 3 }}>Ashanti Region, Ghana · zivarukah.com · WhatsApp @ShepherdJusticeSarpongOduro</p>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, margin: "10px 0 8px" }}>
          <i style={{ flex: 1, maxWidth: 150, borderTop: `1px solid ${GOLD}`, borderBottom: `1px solid ${GOLD}`, height: 2 }} />
          <span style={{ ...serif, fontSize: 17, letterSpacing: 5, color: MAROON, fontWeight: 700 }}>❦ TERMINAL REPORT ❦</span>
          <i style={{ flex: 1, maxWidth: 150, borderTop: `1px solid ${GOLD}`, borderBottom: `1px solid ${GOLD}`, height: 2 }} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1.35fr 1fr 1fr", gap: "7px 18px", fontSize: 13, margin: "4px 6px 8px" }}>
          {[
            ["Name", student.full_name],
            ["Class", student.class_level || "–"],
            ["ID", student.student_no],
            ["Term", report.term],
            ["Year", report.academic_year],
            ["Mode", student.service === "home" ? "Home Service" : "Online"],
          ].map(([k, v]) => (
            <div key={k} style={{ display: "flex", alignItems: "baseline", gap: 6, whiteSpace: "nowrap" }}>
              <em style={{ ...serif, fontStyle: "normal", fontSize: 10, letterSpacing: 1.2, color: "#6b5e4c", textTransform: "uppercase" }}>{k}</em>
              <b style={{ flex: 1, borderBottom: "1px dotted #7a8aa3", color: NAVY, fontSize: 14, paddingLeft: 3, overflow: "hidden", textOverflow: "ellipsis" }}>{v}</b>
            </div>
          ))}
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", borderTop: `2px solid ${NAVY}`, borderBottom: `2px solid ${NAVY}` }}>
          <thead>
            <tr>
              <th style={th}>No.</th>
              <th style={{ ...th, textAlign: "left" }}>Subject</th>
              <th style={th}>
                Class Work
                <br />
                50%
              </th>
              <th style={th}>
                Test
                <br />
                50%
              </th>
              <th style={th}>
                Total
                <br />
                100%
              </th>
              <th style={th}>Grade</th>
              <th style={{ ...th, textAlign: "left" }}>Level</th>
              <th style={{ ...th, textAlign: "left", borderRight: "none" }}>Teacher&apos;s Remark</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => {
              const g = gradeFor(totals[i]);
              const bg = i % 2 ? "rgba(11,79,156,.05)" : undefined;
              return (
                <tr key={i}>
                  <td style={{ ...td, color: "#7a6c57", width: 22, background: bg }}>{i + 1}</td>
                  <td style={{ ...td, textAlign: "left", background: bg }}>{s.subject}</td>
                  <td style={{ ...td, background: bg }}>{s.class_score ?? "–"}</td>
                  <td style={{ ...td, background: bg }}>{s.test_score ?? "–"}</td>
                  <td style={{ ...td, fontWeight: 700, color: NAVY, background: bg }}>{totals[i]}</td>
                  <td style={{ ...td, ...serif, fontWeight: 700, color: MAROON, fontSize: 14, background: bg }}>{g.grade}</td>
                  <td style={{ ...td, textAlign: "left", fontStyle: "italic", fontSize: 12, background: bg }}>{g.level === "Approaching Proficiency" ? "Appr. Proficiency" : g.level}</td>
                  <td style={{ ...td, textAlign: "left", fontStyle: "italic", fontSize: 12, borderRight: "none", background: bg }}>{s.remark}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ ...serif, fontWeight: 700, color: NAVY }}>
              <td style={{ ...td, background: "rgba(212,160,23,.16)", borderTop: `1.5px solid ${GOLD}` }} />
              <td style={{ ...td, textAlign: "left", background: "rgba(212,160,23,.16)", borderTop: `1.5px solid ${GOLD}` }}>Overall Total</td>
              <td style={{ ...td, background: "rgba(212,160,23,.16)", borderTop: `1.5px solid ${GOLD}` }} />
              <td style={{ ...td, background: "rgba(212,160,23,.16)", borderTop: `1.5px solid ${GOLD}` }} />
              <td style={{ ...td, background: "rgba(212,160,23,.16)", borderTop: `1.5px solid ${GOLD}` }}>
                {overall} / {rows.length * 100}
              </td>
              <td colSpan={3} style={{ ...td, textAlign: "left", borderRight: "none", background: "rgba(212,160,23,.16)", borderTop: `1.5px solid ${GOLD}` }}>
                Average Score: {average.toFixed(1)}% · {gradeFor(average).level}
              </td>
            </tr>
          </tfoot>
        </table>

        <div style={{ display: "flex", gap: 14, marginTop: 20 }}>
          <div style={{ flex: 1, border: `1px solid ${GOLD}`, padding: "9px 11px 7px", position: "relative", background: "rgba(255,255,255,.35)" }}>
            <h4 style={legend}>Attendance &amp; Conduct</h4>
            {[
              ["Lessons attended", report.lessons_attended != null && report.lessons_total ? `${report.lessons_attended} out of ${report.lessons_total}` : "–"],
              ["Conduct", report.conduct || "–"],
              ["Attitude to work", report.attitude || "–"],
              ["Interest", report.interest || "–"],
            ].map(([k, v]) => (
              <p key={k} style={{ margin: "4px 0", fontSize: 12.5, display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span>{k}</span>
                <b style={{ color: NAVY }}>{v}</b>
              </p>
            ))}
          </div>
          <div style={{ flex: 0.85, border: `1px solid ${GOLD}`, padding: "9px 11px 7px", position: "relative", background: "rgba(255,255,255,.35)" }}>
            <h4 style={legend}>Grading System</h4>
            {GRADES.map((g, i) => (
              <p key={g.grade} style={{ margin: "3px 0", fontSize: 11.5, display: "flex", gap: 10 }}>
                <b style={{ ...serif, color: MAROON, width: 24 }}>{g.grade}</b>
                <span>
                  {g.min} – {i === 0 ? 100 : GRADES[i - 1].min - 1} &nbsp;{g.level}
                </span>
              </p>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 22, border: `1px solid ${GOLD}`, padding: "10px 12px 8px", position: "relative", background: "rgba(255,255,255,.35)" }}>
          <h4 style={legend}>Class Teacher&apos;s Remarks</h4>
          <p style={{ margin: 0, fontStyle: "italic", fontSize: 13.5, lineHeight: 1.55, borderBottom: "1px dotted #7a8aa3", minHeight: 42 }}>{report.teacher_remark}</p>
        </div>

        {materials.length > 0 && (
          <div style={{ marginTop: 20, border: `1px solid ${GOLD}`, padding: "10px 12px 8px", position: "relative", background: "rgba(255,255,255,.35)" }}>
            <h4 style={legend}>Materials Needed</h4>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.6 }}>
              {materials.map((m, i) => (
                <span key={i}>
                  {i > 0 && "  ·  "}
                  <b style={{ color: NAVY }}>{m.item}</b>
                  {m.quantity ? ` × ${m.quantity}` : ""}
                </span>
              ))}
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 10.5, fontStyle: "italic", color: "#5a6b82" }}>Please provide these items for the learner&apos;s lessons.</p>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginTop: 14 }}>
          <span>
            Next term begins: <b style={{ color: NAVY }}>{report.next_term_begins ? niceDate(report.next_term_begins) : "To be announced"}</b>
          </span>
          <span>
            Fees balance: <b style={{ color: NAVY }}>{cedis(balance)}</b>
          </span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 10 }}>
          <div style={{ width: 210, textAlign: "center", fontSize: 11.5 }}>
            <div style={{ fontFamily: '"TeX Gyre Chorus", "Brush Script MT", cursive', fontStyle: "italic", fontSize: 28, color: "#0b4f9c", height: 36, lineHeight: "36px" }}>J. S. Oduro</div>
            <div style={{ ...serif, borderTop: "1px solid #3d342a", paddingTop: 2, letterSpacing: 0.8 }}>Shepherd Justice Sarpong Oduro</div>
            <small style={{ color: "#6b5e4c", fontStyle: "italic" }}>Founder &amp; Class Teacher</small>
          </div>
          <div style={{ marginBottom: -14 }}>
            <Seal />
          </div>
          <div style={{ width: 210, textAlign: "center", fontSize: 11.5 }}>
            <div style={{ height: 36 }} />
            <div style={{ ...serif, borderTop: "1px solid #3d342a", paddingTop: 2, letterSpacing: 0.8 }}>Parent / Guardian</div>
            <small style={{ color: "#6b5e4c", fontStyle: "italic" }}>Date: ...........................</small>
          </div>
        </div>

        <p style={{ textAlign: "center", fontSize: 9.5, color: "#7a6c57", fontStyle: "italic", marginTop: 26 }}>
          Issued {niceDate(report.issued_on)} · Verify online at zivarukah.com/students
        </p>
      </div>
    </div>
  );
}
