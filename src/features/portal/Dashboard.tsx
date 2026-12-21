import type React from "react";
import Link from "next/link";
import { CATEGORIES, cedis, currentAcademicYear, gradeFor, niceDate, type PortalStudent } from "@/server/portal/core";
import { clock, DAYS, materialsFor, meetingDays, meetingsFor, overview, registrationsFor } from "@/server/portal/data";
import { portalPaymentsEnabled } from "@/server/portal/payments";
import { PayButton } from "@/features/portal/PayButton";
import { DataTable, InfoTable, PanelHeading, type PortalView } from "@/features/portal/PortalShell";

export function resolveView(wanted: unknown, viewer: "student" | "parent"): PortalView {
  const ok: string[] = ["details", "timetable", "materials", "results", "reports", "fees", "notices", ...(viewer === "student" ? ["tasks"] : [])];
  return typeof wanted === "string" && ok.includes(wanted) ? (wanted as PortalView) : "details";
}

const link = "font-semibold text-[#0b4f9c] underline";

/** One part of the portal, shown in the right-hand panel as formal tables. */
export async function Dashboard({ student, viewer, view }: { student: PortalStudent; viewer: "student" | "parent"; view: PortalView }) {
  const o = await overview(student);

  if (view === "details") {
    const reg = await registrationsFor(student.id);
    const meets = await meetingsFor(student.id);
    const daysRow: [string, React.ReactNode] = ["Lesson days", meets.length ? `${meetingDays(meets)} (${meets.length} a week)` : "–"];
    const cat = CATEGORIES[student.category] ?? CATEGORIES.basic;
    const uni = student.category === "university";
    // Registered subjects/courses; older learners may only have the free-text list.
    const list = reg.courses.length ? reg.courses.map((c) => ({ code: c.code, title: c.title })) : student.subjects.map((t) => ({ code: "", title: t }));
    const yearLabel = reg.year ?? currentAcademicYear();
    const rows: [string, React.ReactNode][] = uni
      ? [
          ["Name", student.full_name],
          ["Reg. number", student.reg_number || student.student_no],
          ["Level", student.level || "–"],
          ["Programme", student.programme || "–"],
          ["Major", student.major || "–"],
          ["Institution", student.institution || "–"],
          ["Lessons", student.service === "home" ? "Home service" : "Online"],
          daysRow,
          [`${cat.items} registered`, String(list.length)],
        ]
      : [
          ["Name", student.full_name],
          ["Student ID", student.student_no],
          ["Class", student.class_level || "–"],
          ["School", student.school || "–"],
          ["Lessons", student.service === "home" ? "Home service" : "Online"],
          daysRow,
          [`${cat.items} registered`, String(list.length)],
          ["Average score", o.average == null ? "–" : `${o.average}%`],
          ["Fees balance", cedis(o.balance)],
        ];
    return (
      <>
        <InfoTable rows={rows} />
        <PanelHeading>
          {cat.items} registered for {yearLabel}
        </PanelHeading>
        <DataTable
          head={uni ? ["", "Code", "Title"] : ["No.", cat.item]}
          rows={list.map((c, i) => (uni ? [i + 1, <b key="c" className="whitespace-nowrap text-[#06306b]">{c.code || "–"}</b>, <span key="t" className="uppercase">{c.title}</span>] : [i + 1, <span key="t" className="uppercase">{c.title}</span>]))}
          empty={`No ${cat.items.toLowerCase()} registered yet.`}
        />
        {list.length > 0 && (
          <p className="mt-2 text-right text-[11px] font-bold uppercase text-[#06306b] sm:text-xs">
            Total {cat.items.toLowerCase()} registered: {list.length}
          </p>
        )}
      </>
    );
  }

  if (view === "timetable") {
    const meets = await meetingsFor(student.id);
    return (
      <>
        <InfoTable
          rows={[
            ["Name", student.full_name],
            ["Lessons", student.service === "home" ? "Home service" : "Online"],
            ["Days a week", meets.length ? `${new Set(meets.map((m) => m.day)).size} (${meetingDays(meets)})` : "–"],
          ]}
        />
        <PanelHeading>Weekly lesson timetable</PanelHeading>
        <DataTable
          head={["Day", "Time", "Subject / course", "Note"]}
          empty="Lesson days have not been set yet."
          rows={meets.map((m) => [
            <b key="d" className="uppercase text-[#06306b]">{DAYS[m.day]}</b>,
            <span key="t" className="whitespace-nowrap">
              {clock(m.starts)}
              {m.ends ? ` – ${clock(m.ends)}` : ""}
            </span>,
            <span key="s" className="uppercase">{m.subject || "–"}</span>,
            m.note || "",
          ])}
        />
      </>
    );
  }

  if (view === "materials") {
    const mats = await materialsFor(student.id);
    const needed = mats.filter((m) => m.status === "needed");
    return (
      <>
        <InfoTable rows={[["Name", student.full_name], ["Still needed", String(needed.length)], ["Already provided", String(mats.length - needed.length)]]} />
        <PanelHeading>Materials the learner needs</PanelHeading>
        <DataTable
          head={["No.", "Item", "Quantity", "Status"]}
          empty="No materials listed yet."
          rows={mats.map((m, i) => [
            i + 1,
            <span key="i">
              <span className="uppercase">{m.item}</span>
              {m.note && <span className="block text-[11px] text-[#5a6b82]">{m.note}</span>}
            </span>,
            m.quantity || "–",
            m.status === "needed" ? <b key="s" className="text-[#b45309]">Needed</b> : <span key="s" className="text-emerald-700">Provided ✓</span>,
          ])}
        />
        <p className="mt-2 text-[11px] text-[#5a6b82]">Materials still needed are also printed on the terminal report.</p>
      </>
    );
  }

  if (view === "results") {
    return (
      <>
        <InfoTable rows={[["Name", student.full_name], ["Student ID", student.student_no], ["Average score", o.average == null ? "–" : `${o.average}%`]]} />
        <PanelHeading>Scores recorded</PanelHeading>
        <DataTable
          head={["Date", "Subject", "Assessment", "Score", "Grade"]}
          empty="No scores yet. Scores appear here after the teacher marks the work."
          rows={o.scores.map((s) => {
            const pct = Math.round((s.score / s.out_of) * 100);
            return [
              <span key="d" className="whitespace-nowrap">{niceDate(s.taken_on)}</span>,
              <span key="s" className="uppercase">{s.subject}</span>,
              <span key="t">
                {s.title || "–"}
                {s.comment && <span className="block text-[11px] italic text-[#5a6b82]">“{s.comment}”</span>}
              </span>,
              <b key="sc" className="whitespace-nowrap text-[#06306b]">
                {s.score}/{s.out_of}
              </b>,
              <b key="g" className="text-[#b8860b]">{gradeFor(pct).grade}</b>,
            ];
          })}
        />
      </>
    );
  }

  if (view === "reports") {
    return (
      <>
        <InfoTable rows={[["Name", student.full_name], ["Student ID", student.student_no], ["Class", student.class_level || "–"]]} />
        <PanelHeading>Terminal reports issued</PanelHeading>
        <DataTable
          head={["No.", "Term", "Year", "Issued", ""]}
          empty="No report yet. The report appears here at the end of the term."
          rows={o.reports.map((r, i) => [
            i + 1,
            <span key="t" className="uppercase">{r.term}</span>,
            r.academic_year,
            <span key="d" className="whitespace-nowrap">{niceDate(r.issued_on)}</span>,
            <Link key="l" href={`/students/report/${r.id}`} className={link}>
              View
            </Link>,
          ])}
        />
      </>
    );
  }

  if (view === "fees") {
    const canPay = portalPaymentsEnabled();
    const billed = o.bills.filter((b) => b.status !== "cancelled").reduce((s, b) => s + b.amount_ghs, 0);
    const paid = o.payments.filter((p) => p.status === "paid");
    return (
      <>
        <InfoTable
          rows={[
            ["Name", student.full_name],
            ["Total billed", cedis(billed)],
            ["Total paid", cedis(paid.reduce((s, p) => s + p.amount_ghs, 0))],
            ["Balance", <b key="b" className={o.balance > 0 ? "text-[#b45309]" : "text-emerald-700"}>{cedis(o.balance)}</b>],
          ]}
        />
        <PanelHeading>Bills</PanelHeading>
        <DataTable
          head={["Bill", "Amount", "Balance", ""]}
          empty="No bills yet."
          rows={o.bills.map((b) => [
            <span key="t">
              <span className="uppercase">{b.title}</span>
              {b.due_on && b.balance > 0 && <span className="block text-[11px] text-[#5a6b82]">Due {niceDate(b.due_on)}</span>}
            </span>,
            <span key="a" className="whitespace-nowrap">{cedis(b.amount_ghs)}</span>,
            <span key="bal" className="whitespace-nowrap">{b.status === "cancelled" ? "Cancelled" : b.balance <= 0 ? "Paid ✓" : cedis(b.balance)}</span>,
            b.status === "open" && b.balance > 0 && canPay ? <PayButton key="p" billId={b.id} studentId={student.id} label="Pay" /> : "",
          ])}
        />
        {!canPay && o.balance > 0 && <p className="mt-2 text-[11px] text-[#5a6b82]">Please pay the teacher in person or by MoMo.</p>}
        <PanelHeading>Payments received</PanelHeading>
        <DataTable
          head={["Date", "Amount", "Method"]}
          empty="No payments yet."
          rows={paid.map((p) => [
            <span key="d" className="whitespace-nowrap">{niceDate(p.paid_at ?? p.created_at)}</span>,
            <span key="a" className="whitespace-nowrap">{cedis(p.amount_ghs)}</span>,
            p.method === "paystack" ? "Online (Paystack)" : p.method === "momo" ? "MoMo" : p.method === "cash" ? "Cash" : "Other",
          ])}
        />
      </>
    );
  }

  if (view === "notices") {
    return (
      <DataTable
        head={["Date", "Notice"]}
        empty="No notices yet."
        rows={o.notices.map((n) => [
          <span key="d" className="whitespace-nowrap">{niceDate(n.created_at)}</span>,
          <span key="n">
            <b className="uppercase text-[#06306b]">{n.title}</b>
            {n.body && <span className="mt-0.5 block whitespace-pre-line">{n.body}</span>}
          </span>,
        ])}
      />
    );
  }

  // tasks (students only)
  return (
    <DataTable
      head={["Task", "Subject", "Due", "Status"]}
      empty="No online tasks yet."
      rows={o.tasks.map((t) => [
        <span key="t" className="uppercase">{t.title}</span>,
        <span key="s" className="uppercase">{t.subject || "–"}</span>,
        <span key="d" className="whitespace-nowrap">{t.due_on ? niceDate(t.due_on) : "–"}</span>,
        t.answer ? (
          <span key="a" className="whitespace-nowrap">
            <b className="text-[#06306b]">
              {t.answer.score}/{t.answer.out_of}
            </b>
            <span className="block text-[11px] text-[#5a6b82]">{t.answer.status === "marked" ? "Marked" : "Waiting"}</span>
          </span>
        ) : viewer === "student" ? (
          <Link key="l" href={`/students/task/${t.id}`} className={link}>
            Start
          </Link>
        ) : (
          "Not done"
        ),
      ])}
    />
  );
}
