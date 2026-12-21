"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addParent, createStudent, createTask, resetCode, type NewCodes } from "@/features/portal/adminActions";

import { field } from "@/features/portal/styles";
const btn = "rounded-full bg-[#0d2a5c] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60";

function wa(phone: string, text: string) {
  return `https://wa.me/233${phone.slice(1)}?text=${encodeURIComponent(text)}`;
}

function CodeBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[#0d2a5c] bg-[#f5f8ff] p-3 text-center">
      <p className="text-xs text-black/60">{label}</p>
      <p className="mt-1 text-3xl font-bold tracking-[0.4em] text-[#0d2a5c]">{value}</p>
    </div>
  );
}

/** Add a learner. The codes show here once (only scrambled copies are stored), with a WhatsApp send button. */
export function AddStudentForm() {
  const router = useRouter();
  const [category, setCategory] = useState("basic");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<NewCodes | null>(null);

  if (done) {
    const msg =
      `Hello${done.parentName ? ` ${done.parentName}` : ""}, welcome to the ZIVA Special Classes Students Portal.\n\n` +
      `Open: https://zivarukah.com/students\n\n` +
      `STUDENT sign-in\nName: ${done.studentName}\nCode: ${done.studentPin}\n` +
      (done.parentPin ? `\nPARENT sign-in\nPhone: ${done.parentPhone}\nCode: ${done.parentPin}\n` : done.parentExisted ? `\nPARENT: use your usual phone and code; ${done.studentName} now appears in your portal.\n` : "") +
      `\nPlease keep the codes private.`;
    return (
      <div className="flex flex-col gap-3 rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4 text-black">
        <p className="font-bold">✅ {done.studentName} added ({done.studentNo})</p>
        <p className="text-sm">Write these codes down or send them now. They are shown only this once; you can make new ones later.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {done.studentPin && <CodeBox label={`Student: ${done.studentName}`} value={done.studentPin} />}
          {done.parentPin && <CodeBox label={`Parent: ${done.parentPhone}`} value={done.parentPin} />}
        </div>
        {done.parentExisted && <p className="text-sm">This parent's phone was already in the portal, so they keep their code and now also see this learner.</p>}
        {done.parentPhone && (
          <a href={wa(done.parentPhone, msg)} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#25D366] px-5 py-3 text-center font-bold text-black">
            💬 Send to parent on WhatsApp
          </a>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => router.push(`/admin/students/${done.studentId}`)}>
            Open {done.studentName}
          </button>
          <button type="button" className="rounded-full border border-black/20 px-5 py-2.5 text-sm font-semibold" onClick={() => setDone(null)}>
            Add another learner
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          const r = await createStudent(new FormData(e.currentTarget));
          if (r.ok) {
            setDone(r);
            router.refresh();
          } else setError(r.message);
        } catch {
          setError("Something went wrong. Please try again.");
        }
        setBusy(false);
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <label className="text-sm font-semibold sm:col-span-2">
        Learner&apos;s full name *
        <input name="full_name" required maxLength={120} className={field} placeholder="e.g. Kofi Asante" />
      </label>
      <label className="text-sm font-semibold sm:col-span-2">
        Learner group
        <select name="category" value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
          <option value="basic">Primary / JHS</option>
          <option value="shs">SHS</option>
          <option value="university">University (online learner)</option>
        </select>
      </label>
      {category === "university" ? (
        <UniversityFields />
      ) : (
        <>
          <label className="text-sm font-semibold">
            Class
            <input name="class_level" maxLength={40} className={field} placeholder="e.g. Class 4, JHS 2, SHS 1" />
          </label>
          <label className="text-sm font-semibold">
            School
            <input name="school" maxLength={120} className={field} placeholder="Optional" />
          </label>
        </>
      )}
      <p className="text-xs text-black/60 sm:col-span-2 dark:text-white/60">After saving, open the learner and tick their {category === "university" ? "courses" : "subjects"} under “Registered subjects / courses”.</p>
      <label className="text-sm font-semibold">
        Lessons
        <select name="service" className={field} defaultValue="home">
          <option value="home">Home service</option>
          <option value="online">Online</option>
        </select>
      </label>
      <div className="hidden sm:block" />
      <label className="text-sm font-semibold">
        Parent&apos;s name
        <input name="parent_name" maxLength={120} className={field} placeholder="e.g. Mrs Asante" />
      </label>
      <label className="text-sm font-semibold">
        Parent&apos;s phone (for parent sign-in)
        <input name="parent_phone" maxLength={30} inputMode="tel" className={field} placeholder="024 000 0000" />
      </label>
      <label className="text-sm font-semibold">
        Relationship
        <input name="relationship" maxLength={40} className={field} placeholder="Mother, Father, Guardian…" />
      </label>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2">
        <button disabled={busy} className={btn}>
          {busy ? "Saving…" : "Add learner and make codes"}
        </button>
      </div>
    </form>
  );
}

/** "New code" button: shows the new 4 digits once, with a WhatsApp button when there is a phone. */
export function ResetCodeButton({ kind, id, label, phone, name }: { kind: "student" | "parent"; id: string; label: string; phone?: string; name: string }) {
  const [pin, setPin] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (pin) {
    const text =
      kind === "student"
        ? `ZIVA Students Portal (https://zivarukah.com/students)\nNew STUDENT code for ${name}: ${pin}\nSign in with the name "${name}" and this code.`
        : `ZIVA Students Portal (https://zivarukah.com/students)\nYour new PARENT code: ${pin}\nSign in with your phone number ${phone} and this code.`;
    return (
      <div className="flex flex-col gap-2">
        <CodeBox label={`New ${kind} code (shown once)`} value={pin} />
        {phone && (
          <a href={wa(phone, text)} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#25D366] px-4 py-2 text-center text-sm font-bold text-black">
            💬 Send on WhatsApp
          </a>
        )}
      </div>
    );
  }
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          if (!window.confirm(`Make a new code? The old code stops working and ${name} is signed out.`)) return;
          setBusy(true);
          const r = await resetCode(kind, id).catch(() => ({ ok: false as const, message: "Try again." }));
          if (r.ok) setPin(r.pin);
          else setError(r.message);
          setBusy(false);
        }}
        className="rounded-full border border-black/20 px-4 py-2 text-sm font-semibold"
      >
        {busy ? "…" : label}
      </button>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function AddParentForm({ studentId, studentName }: { studentId: string; studentName: string }) {
  const router = useRouter();
  const [result, setResult] = useState<{ pin: string | null; phone: string } | null>(null);
  const [error, setError] = useState("");
  if (result) {
    return result.pin ? (
      <div className="flex flex-col gap-2">
        <CodeBox label={`Parent ${result.phone} (shown once)`} value={result.pin} />
        <a
          href={wa(result.phone, `ZIVA Students Portal (https://zivarukah.com/students)\nPARENT sign-in for ${studentName}\nPhone: ${result.phone}\nCode: ${result.pin}`)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-[#25D366] px-4 py-2 text-center text-sm font-bold text-black"
        >
          💬 Send on WhatsApp
        </a>
      </div>
    ) : (
      <p className="text-sm text-emerald-800">✅ Linked. This parent already had a code and now sees {studentName} too.</p>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        const r = await addParent(new FormData(e.currentTarget)).catch(() => ({ ok: false as const, message: "Try again." }));
        if (r.ok) {
          setResult({ pin: r.pin, phone: r.phone });
          router.refresh();
        } else setError(r.message);
      }}
      className="grid gap-2 sm:grid-cols-3"
    >
      <input type="hidden" name="student_id" value={studentId} />
      <input name="parent_name" placeholder="Parent's name" maxLength={120} className={field} />
      <input name="phone" required placeholder="Phone, e.g. 024 000 0000" inputMode="tel" maxLength={30} className={field} />
      <input name="relationship" placeholder="Mother, Father…" maxLength={40} className={field} />
      {error && <p className="text-sm text-red-700 sm:col-span-3">{error}</p>}
      <div className="sm:col-span-3">
        <button className="rounded-full border border-black/20 px-4 py-2 text-sm font-semibold">Add parent</button>
      </div>
    </form>
  );
}

const EXAMPLE = `Q: What is 3/4 + 1/8?
A) 4/12
B) 7/8 *
C) 4/8
D) 1
Q: Write the plural of "child".
= children
Q: Explain in your own words why 2/4 = 1/2. [2]`;

export function CreateTaskForm({ students, classes }: { students: { id: string; full_name: string }[]; classes: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [target, setTarget] = useState("all");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const r = await createTask(new FormData(e.currentTarget)).catch(() => ({ ok: false as const, message: "Try again." }));
        if (r.ok) router.push(`/admin/students/tasks/${r.id}`);
        else {
          setError(r.message);
          setBusy(false);
        }
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <label className="text-sm font-semibold">
        Title *
        <input name="title" required maxLength={120} className={field} placeholder="Fractions practice" />
      </label>
      <label className="text-sm font-semibold">
        Subject
        <input name="subject" maxLength={80} className={field} placeholder="Mathematics" />
      </label>
      <label className="text-sm font-semibold">
        For
        <select name="target" value={target} onChange={(e) => setTarget(e.target.value)} className={field}>
          <option value="all">All learners</option>
          <option value="class">One class</option>
          <option value="student">One learner</option>
        </select>
      </label>
      {target === "class" ? (
        <label className="text-sm font-semibold">
          Class
          <select name="class_level" className={field}>
            {classes.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      ) : target === "student" ? (
        <label className="text-sm font-semibold">
          Learner
          <select name="student_id" className={field}>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="hidden sm:block" />
      )}
      <label className="text-sm font-semibold">
        Due date
        <input name="due_on" type="date" className={field} />
      </label>
      <label className="text-sm font-semibold sm:col-span-2">
        Instructions (optional)
        <textarea name="instructions" rows={2} maxLength={1000} className={field} />
      </label>
      <label className="text-sm font-semibold sm:col-span-2">
        Questions *
        <textarea name="questions" required rows={12} className={`${field} font-mono`} placeholder={EXAMPLE} />
      </label>
      <div className="rounded-lg bg-black/[0.04] p-3 text-xs leading-5 sm:col-span-2 dark:bg-white/10">
        <b>How to type questions:</b> start each with <code>Q:</code>. Choices: <code>A)</code> <code>B)</code>… and put <code>*</code> after the right one. Short answer: a line starting with <code>=</code> (several right answers: <code>= big | large</code>). No choices and no <code>=</code> line: a written answer you mark yourself. Marks: add <code>[2]</code> at the end of the question (default 1).
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2">
        <button disabled={busy} className={btn}>
          {busy ? "Saving…" : "Post task"}
        </button>
      </div>
    </form>
  );
}

/** Extra boxes for an online university learner (shown like a university portal). */
export function UniversityFields({ v }: { v?: { programme: string; major: string; level: string; institution: string; reg_number: string; class_level?: string } }) {
  return (
    <>
      <label className="text-sm font-semibold">
        Reg. / index number at the university
        <input name="reg_number" defaultValue={v?.reg_number} maxLength={60} className={field} placeholder="e.g. BJHSE/ER/15/24/0032" />
      </label>
      <label className="text-sm font-semibold">
        Level
        <input name="level" defaultValue={v?.level} maxLength={40} className={field} placeholder="e.g. 300" />
      </label>
      <label className="text-sm font-semibold sm:col-span-2">
        Programme
        <input name="programme" defaultValue={v?.programme} maxLength={160} className={field} placeholder="e.g. Bachelor of Education (JHS Education)" />
      </label>
      <label className="text-sm font-semibold">
        Major
        <input name="major" defaultValue={v?.major} maxLength={160} className={field} placeholder="e.g. English and Social Studies" />
      </label>
      <label className="text-sm font-semibold">
        University / centre
        <input name="institution" defaultValue={v?.institution} maxLength={160} className={field} placeholder="e.g. University of Cape Coast" />
      </label>
      <input type="hidden" name="class_level" value={v?.class_level ?? ""} />
    </>
  );
}
