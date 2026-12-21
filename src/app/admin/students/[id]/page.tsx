import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { CATEGORIES, cedis, currentAcademicYear, db, niceDate, STUDENT_COLUMNS, type PortalStudent } from "@/server/portal/core";
import { billsFor, clock, DAYS, materialsFor, meetingsFor, registrationsFor, subjectNamesFor, type Course, type Score } from "@/server/portal/data";
import { AddParentForm, ResetCodeButton, UniversityFields } from "@/features/portal/AdminForms";
import { field } from "@/features/portal/styles";
import {
  addBill,
  addNotice,
  addScore,
  cancelBill,
  deleteScore,
  deleteStudent,
  recordPayment,
  addMeeting,
  addMaterial,
  setMaterialStatus,
  deleteMeeting,
  saveRegistrations,
  setStudentStatus,
  unlinkParent,
  updateStudent,
} from "@/features/portal/adminActions";

export const metadata: Metadata = { title: "Learner" };
export const dynamic = "force-dynamic";

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}
const small = "rounded-full border border-black/20 px-3 py-1.5 text-xs font-semibold";
const go = "rounded-full bg-[#0d2a5c] px-4 py-2 text-sm font-bold text-white";

export default async function AdminStudentPage({ params }: PageProps<"/admin/students/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await db().from("sp_students").select(STUDENT_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();
  const st = data as PortalStudent;
  const [{ data: links }, { data: scoreRows }, { data: reports }, money] = await Promise.all([
    db().from("sp_parent_students").select("relationship, sp_parents(id, full_name, phone)").eq("student_id", id),
    db().from("sp_scores").select("id, subject, title, score, out_of, taken_on, comment").eq("student_id", id).order("taken_on", { ascending: false }).limit(100),
    db().from("sp_reports").select("id, term, academic_year, released, issued_on").eq("student_id", id).order("created_at", { ascending: false }),
    billsFor(id),
  ]);
  const reg = await registrationsFor(id);
  const regYear = reg.year ?? currentAcademicYear();
  const { data: courseRows } = await db().from("sp_courses").select("id, category, code, title, active, sort").eq("category", st.category).order("sort").order("code").order("title");
  const catalogue = ((courseRows ?? []) as Course[]).filter((c) => c.active || reg.courses.some((r) => r.id === c.id));
  const registered = new Set(reg.courses.map((c) => c.id));
  const cat = CATEGORIES[st.category] ?? CATEGORIES.basic;
  const subjectNames = await subjectNamesFor(st);
  const meets = await meetingsFor(id);
  const mats = await materialsFor(id);
  const parents = ((links ?? []) as unknown as { relationship: string; sp_parents: { id: string; full_name: string; phone: string } | null }[]).filter((l) => l.sp_parents);
  const scores = (scoreRows ?? []) as Score[];
  const today = new Date().toISOString().slice(0, 10);

  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/students" className="text-sm font-semibold underline">
        ← All learners
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{st.full_name}</h1>
      <p className="text-sm text-foreground/60">
        {st.student_no} · {st.status === "active" ? "Active" : "Stopped"} · owes {cedis(money.balance)}
      </p>

      <div className="mt-5 flex flex-col gap-4">
        <Box title="🔑 Sign-in codes">
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-sm">
                <b>Student:</b> signs in with the name <b>{st.full_name}</b> and a 4-digit code.
              </p>
              <div className="mt-2">
                <ResetCodeButton kind="student" id={st.id} label="Make a new student code" name={st.full_name} phone={parents[0]?.sp_parents?.phone} />
              </div>
            </div>
            {parents.map((l) => (
              <div key={l.sp_parents!.id} className="border-t border-black/10 pt-3 dark:border-white/10">
                <p className="text-sm">
                  <b>Parent:</b> {l.sp_parents!.full_name || "(no name)"} {l.relationship && `(${l.relationship})`} · {l.sp_parents!.phone}
                </p>
                <div className="mt-2 flex flex-wrap items-start gap-2">
                  <ResetCodeButton kind="parent" id={l.sp_parents!.id} label="Make a new parent code" name={l.sp_parents!.full_name || l.sp_parents!.phone} phone={l.sp_parents!.phone} />
                  <form action={unlinkParent}>
                    <input type="hidden" name="student_id" value={st.id} />
                    <input type="hidden" name="parent_id" value={l.sp_parents!.id} />
                    <button className={small}>Remove from this learner</button>
                  </form>
                </div>
              </div>
            ))}
            <div className="border-t border-black/10 pt-3 dark:border-white/10">
              <p className="mb-2 text-sm font-semibold">Add a parent</p>
              <AddParentForm studentId={st.id} studentName={st.full_name} />
            </div>
            <p className="text-xs text-foreground/60">A new code also unlocks a login that was locked after 5 wrong tries.</p>
          </div>
        </Box>

        <Box title={`📚 Registered ${cat.items.toLowerCase()} (${reg.courses.length})`}>
          <form action={saveRegistrations} className="flex flex-col gap-3">
            <input type="hidden" name="student_id" value={st.id} />
            <label className="text-sm">
              Academic year
              <input name="academic_year" defaultValue={regYear} pattern="\d{4}/\d{4}" className={`${field} max-w-[10rem]`} />
            </label>
            {catalogue.length === 0 ? (
              <p className="text-sm text-foreground/60">
                No {cat.items.toLowerCase()} in the list for {cat.label} yet.{" "}
                <Link href="/admin/students/subjects" className="underline">
                  Add them here
                </Link>
                .
              </p>
            ) : (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {catalogue.map((c) => (
                  <label key={c.id} className="flex items-start gap-2 rounded-lg border border-black/10 px-3 py-2 text-sm dark:border-white/10">
                    <input type="checkbox" name="course_id" value={c.id} defaultChecked={registered.has(c.id)} className="mt-0.5 h-4 w-4" />
                    <span>
                      {c.code && <b className="mr-1">{c.code}</b>}
                      {c.title}
                    </span>
                  </label>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button className={go}>Save {cat.items.toLowerCase()}</button>
              <Link href="/admin/students/subjects" className="text-sm underline">
                Edit the {cat.items.toLowerCase()} list
              </Link>
            </div>
            <p className="text-xs text-foreground/60">The ticked {cat.items.toLowerCase()} show on the learner&apos;s Personal Details page, with the number registered.</p>
          </form>
        </Box>

        <Box title={`🗓️ Lesson days (${meets.length})`}>
          <form action={addMeeting} className="grid gap-2 sm:grid-cols-5">
            <input type="hidden" name="student_id" value={st.id} />
            <select name="day" className={field} defaultValue="1">
              {DAYS.slice(1).map((d, i) => (
                <option key={d} value={i + 1}>
                  {d}
                </option>
              ))}
            </select>
            <label className="text-xs">
              From
              <input name="starts" type="time" required defaultValue="16:00" className={field} />
            </label>
            <label className="text-xs">
              To
              <input name="ends" type="time" defaultValue="18:00" className={field} />
            </label>
            <input name="subject" list="subjects" placeholder="Subject (optional)" maxLength={160} className={field} />
            <input name="note" placeholder="Note, e.g. at home" maxLength={160} className={field} />
            <div className="sm:col-span-5">
              <button className={go}>Add lesson day</button>
            </div>
          </form>
          {meets.length > 0 && (
            <ul className="mt-3 flex flex-col divide-y divide-black/10 text-sm dark:divide-white/10">
              {meets.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    <b>{DAYS[m.day]}</b> · {clock(m.starts)}
                    {m.ends ? ` – ${clock(m.ends)}` : ""} {m.subject && `· ${m.subject}`} {m.note && `· ${m.note}`}
                  </span>
                  <form action={deleteMeeting}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="student_id" value={st.id} />
                    <button className="text-xs text-red-700 underline">Remove</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Box>

        <Box title={`🎒 Materials needed (${mats.filter((m) => m.status === "needed").length} still needed)`}>
          <form action={addMaterial} className="grid gap-2 sm:grid-cols-4">
            <input type="hidden" name="student_id" value={st.id} />
            <input name="item" required maxLength={160} placeholder="e.g. Mathematical set" className={`${field} sm:col-span-2`} />
            <input name="quantity" maxLength={40} placeholder="Quantity, e.g. 2" className={field} />
            <input name="note" maxLength={160} placeholder="Note (optional)" className={field} />
            <div className="sm:col-span-4">
              <button className={go}>Add material</button>
            </div>
          </form>
          {mats.length > 0 && (
            <ul className="mt-3 flex flex-col divide-y divide-black/10 text-sm dark:divide-white/10">
              {mats.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className={m.status === "provided" ? "text-foreground/50 line-through" : ""}>
                    <b>{m.item}</b> {m.quantity && `× ${m.quantity}`} {m.note && `· ${m.note}`}
                  </span>
                  <span className="flex gap-3">
                    <form action={setMaterialStatus}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="student_id" value={st.id} />
                      <input type="hidden" name="status" value={m.status === "needed" ? "provided" : "needed"} />
                      <button className="text-xs underline">{m.status === "needed" ? "Mark provided" : "Mark needed"}</button>
                    </form>
                    <form action={setMaterialStatus}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="student_id" value={st.id} />
                      <input type="hidden" name="status" value="delete" />
                      <button className="text-xs text-red-700 underline">Remove</button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-foreground/60">Items still needed are printed on the terminal report, for parents who don&apos;t use the portal.</p>
        </Box>

        <Box title="📊 Add a score">
          <form action={addScore} className="grid gap-2 sm:grid-cols-3">
            <input type="hidden" name="student_id" value={st.id} />
            <input name="subject" required list="subjects" placeholder="Subject" maxLength={80} className={field} />
            <datalist id="subjects">
              {subjectNames.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <input name="title" placeholder="What (e.g. Class test)" maxLength={120} className={field} />
            <input name="taken_on" type="date" defaultValue={today} className={field} />
            <input name="score" required inputMode="decimal" placeholder="Score" className={field} />
            <input name="out_of" required inputMode="decimal" placeholder="Out of" defaultValue="20" className={field} />
            <input name="comment" placeholder="Comment (optional)" maxLength={300} className={field} />
            <div className="sm:col-span-3">
              <button className={go}>Save score</button>
            </div>
          </form>
          {scores.length > 0 && (
            <ul className="mt-4 flex flex-col divide-y divide-black/10 text-sm dark:divide-white/10">
              {scores.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    <b>{s.subject}</b> {s.title && `· ${s.title}`} · {niceDate(s.taken_on)}
                  </span>
                  <span className="flex items-center gap-2">
                    <b>
                      {Number(s.score)}/{Number(s.out_of)}
                    </b>
                    <form action={deleteScore}>
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="student_id" value={st.id} />
                      <button className="text-xs text-red-700 underline">Delete</button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Box>

        <Box title="📄 Terminal reports">
          <Link href={`/admin/students/${st.id}/report`} className={go}>
            + New report
          </Link>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {(reports ?? []).map((r) => (
              <li key={r.id}>
                <Link href={`/admin/students/${st.id}/report?rid=${r.id}`} className="flex justify-between rounded-xl border border-black/10 px-3 py-2 dark:border-white/10">
                  <span>
                    {r.term}, {r.academic_year}
                  </span>
                  <span className={r.released ? "text-emerald-700" : "text-amber-700"}>{r.released ? "Released" : "Draft (hidden)"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Box>

        <Box title="💳 Bills and payments">
          <form action={addBill} className="grid gap-2 sm:grid-cols-4">
            <input type="hidden" name="student_id" value={st.id} />
            <input name="title" required placeholder="e.g. January lessons" maxLength={120} className={`${field} sm:col-span-2`} />
            <input name="amount" required inputMode="decimal" placeholder="Amount GH₵" className={field} />
            <input name="due_on" type="date" className={field} />
            <div className="sm:col-span-4">
              <button className={go}>Add bill</button>
            </div>
          </form>
          <ul className="mt-4 flex flex-col gap-3">
            {money.bills.map((b) => (
              <li key={b.id} className="rounded-xl border border-black/10 p-3 text-sm dark:border-white/10">
                <div className="flex justify-between gap-2">
                  <span>
                    <b>{b.title}</b> · {cedis(b.amount_ghs)} {b.due_on && `· due ${niceDate(b.due_on)}`}
                  </span>
                  <span className={b.status === "cancelled" ? "text-foreground/50" : b.balance > 0 ? "font-bold text-amber-700" : "font-bold text-emerald-700"}>
                    {b.status === "cancelled" ? "Cancelled" : b.balance > 0 ? `Owes ${cedis(b.balance)}` : "Paid ✓"}
                  </span>
                </div>
                {b.status === "open" && b.balance > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <form action={recordPayment} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="bill_id" value={b.id} />
                      <input type="hidden" name="student_id" value={st.id} />
                      <input name="amount" defaultValue={b.balance} inputMode="decimal" className={`${field} w-28`} />
                      <select name="method" className={`${field} w-28`}>
                        <option value="cash">Cash</option>
                        <option value="momo">MoMo</option>
                        <option value="other">Other</option>
                      </select>
                      <button className={small}>Record payment</button>
                    </form>
                    <form action={cancelBill}>
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="student_id" value={st.id} />
                      <button className="text-xs text-red-700 underline">Cancel bill</button>
                    </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {money.payments.length > 0 && (
            <>
              <p className="mt-4 text-sm font-semibold">Payments</p>
              <ul className="mt-1 text-sm">
                {money.payments.map((p) => (
                  <li key={p.id} className="flex justify-between border-b border-black/5 py-1.5 dark:border-white/5">
                    <span>
                      {cedis(p.amount_ghs)} · {p.method} {p.reference && `· ${p.reference}`}
                    </span>
                    <span className={p.status === "paid" ? "text-emerald-700" : "text-foreground/50"}>
                      {p.status} · {niceDate(p.paid_at ?? p.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Box>

        <Box title="🔔 Send a notice to this learner">
          <form action={addNotice} className="flex flex-col gap-2">
            <input type="hidden" name="target" value="student" />
            <input type="hidden" name="student_id" value={st.id} />
            <input name="title" required maxLength={120} placeholder="Title" className={field} />
            <textarea name="body" rows={3} maxLength={2000} placeholder="Message" className={field} />
            <div>
              <button className={go}>Send notice</button>
            </div>
          </form>
        </Box>

        <Box title="✏️ Learner details">
          <form action={updateStudent} className="grid gap-2 sm:grid-cols-2">
            <input type="hidden" name="id" value={st.id} />
            <label className="text-sm">
              Full name (used to sign in)
              <input name="full_name" defaultValue={st.full_name} required maxLength={120} className={field} />
            </label>
            <label className="text-sm">
              Learner group
              <select name="category" defaultValue={st.category} className={field}>
                <option value="basic">Primary / JHS</option>
                <option value="shs">SHS</option>
                <option value="university">University (online learner)</option>
              </select>
            </label>
            <label className="text-sm">
              Class
              <input name="class_level" defaultValue={st.class_level} maxLength={40} className={field} />
            </label>
            <label className="text-sm">
              School
              <input name="school" defaultValue={st.school} maxLength={120} className={field} />
            </label>
            <label className="text-sm">
              Lessons
              <select name="service" defaultValue={st.service} className={field}>
                <option value="home">Home service</option>
                <option value="online">Online</option>
              </select>
            </label>
            <input type="hidden" name="subjects" value={st.subjects.join(", ")} />
            <details className="sm:col-span-2" open={st.category === "university"}>
              <summary className="cursor-pointer text-sm font-semibold">University details (online learners)</summary>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <UniversityFields v={st} />
              </div>
            </details>
            <div className="sm:col-span-2">
              <button className={go}>Save details</button>
            </div>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-black/10 pt-3 dark:border-white/10">
            <form action={setStudentStatus}>
              <input type="hidden" name="id" value={st.id} />
              <input type="hidden" name="status" value={st.status === "active" ? "stopped" : "active"} />
              <button className={small}>{st.status === "active" ? "Stop sign-in (learner left)" : "Allow sign-in again"}</button>
            </form>
            <form action={deleteStudent} className="flex items-center gap-2">
              <input type="hidden" name="id" value={st.id} />
              <input name="confirm" placeholder="Type DELETE" className={`${field} w-32`} />
              <button className="text-xs font-semibold text-red-700 underline">Delete learner and all records</button>
            </form>
          </div>
        </Box>
      </div>
    </AdminShell>
  );
}
