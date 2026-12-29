import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { getQuizSchools, getQuizSettings, isQuizOpen } from "@/server/quiz";
import { removeQuizSchool, saveQuizSettings, setLetterReceived } from "@/features/quiz/actions";
import { quizDate, quizNumber } from "@/features/quiz/shared";
import { field } from "@/features/portal/styles";

export const metadata: Metadata = { title: "Schools quiz" };
export const dynamic = "force-dynamic";

const card = "rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900";

export default async function AdminQuizPage() {
  const admin = await requireAdmin();
  const [settings, schools] = await Promise.all([getQuizSettings(), getQuizSchools()]);
  if (!settings) return <AdminShell email={admin.email}>The quiz has not been set up yet.</AdminShell>;
  const letters = schools.filter((x) => x.letter_received_at).length;
  const path = `/quiz/${settings.link_token}`;

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">Schools quiz</h1>
      <div className="mt-5 grid grid-cols-3 gap-3">
        <div className={card}>
          <p className="text-xs text-foreground/60">Registration</p>
          <p className="text-lg font-bold">{isQuizOpen(settings) ? "Open" : "Closed"}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-foreground/60">Schools</p>
          <p className="text-lg font-bold">{schools.length}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-foreground/60">Letters received</p>
          <p className="text-lg font-bold">{letters}</p>
        </div>
      </div>
      {schools.length > 4 && <p className="mt-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-950">More than four schools have registered. Decide whether to hold the ZEC test or accept every school that returns its letter.</p>}

      <section className={`mt-4 ${card}`}>
        <h2 className="font-semibold">Private link for the invitation letter</h2>
        <a href={path} target="_blank" className="mt-1 block break-all text-sm underline">
          zivarukah.com{path}
        </a>
      </section>

      <details className={`mt-4 ${card}`} open={!settings.is_open}>
        <summary className="cursor-pointer font-semibold">Settings</summary>
        <form action={saveQuizSettings} className="mt-4 flex flex-col gap-3">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="is_open" value="yes" defaultChecked={settings.is_open} className="h-5 w-5" />
            Registration is open
          </label>
          <label className="text-sm">
            Last day to register
            <input type="date" name="closes_on" defaultValue={settings.closes_on ?? ""} className={field} />
          </label>
          <label className="text-sm">
            Quiz date and time
            <input name="event_when" defaultValue={settings.event_when} maxLength={80} className={field} />
          </label>
          <label className="text-sm">
            Venue
            <input name="venue" defaultValue={settings.venue} maxLength={120} className={field} />
          </label>
          <label className="text-sm">
            Towns allowed (one on each line)
            <textarea name="towns" defaultValue={settings.towns.join("\n")} rows={6} className={field} />
          </label>
          <div>
            <button className="rounded-full bg-[#0d2a5c] px-6 py-3 text-sm font-bold text-white">Save settings</button>
          </div>
        </form>
      </details>

      <h2 className="mt-8 text-lg font-semibold">Registered schools</h2>
      <ul className="mt-3 flex flex-col gap-3">
        {schools.length === 0 && <li className="text-sm text-foreground/60">No school has registered yet.</li>}
        {schools.map((x) => (
          <li key={x.id} className={card}>
            <p className="font-semibold">{x.school_name}</p>
            <p className="text-sm text-foreground/70">
              {quizNumber(x.seq)} · {x.town}
              {x.landmark ? `, ${x.landmark}` : ""} · {quizDate(x.created_at)}
            </p>
            <p className="mt-2 text-sm">
              Head: {x.head_name}, <a href={`tel:${x.head_phone}`} className="underline">{x.head_phone}</a>
              <br />
              Teacher: {x.teacher_name}, <a href={`tel:${x.teacher_phone}`} className="underline">{x.teacher_phone}</a>
            </p>
            <p className="mt-2 text-sm">{x.learners.map((l) => `${l.role}: ${l.name} (${l.class_level})`).join("; ")}</p>
            <p className={`mt-2 text-sm font-semibold ${x.letter_received_at ? "text-emerald-700" : "text-amber-700"}`}>
              {x.letter_received_at ? `Signed letter received ${quizDate(x.letter_received_at)}` : "Waiting for the signed letter"}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <form action={setLetterReceived}>
                <input type="hidden" name="id" value={x.id} />
                <input type="hidden" name="received" value={x.letter_received_at ? "no" : "yes"} />
                <button className="rounded-full border border-black/20 px-4 py-2 font-semibold dark:border-white/20">{x.letter_received_at ? "Mark as not received" : "Letter received"}</button>
              </form>
              <a href={`/quiz/letter/${x.slip_token}`} target="_blank" className="underline">
                Open letter
              </a>
              <details>
                <summary className="cursor-pointer text-red-700">Remove</summary>
                <form action={removeQuizSchool} className="mt-2">
                  <input type="hidden" name="id" value={x.id} />
                  <button className="rounded-full bg-red-700 px-4 py-2 font-semibold text-white">Yes, delete this registration</button>
                </form>
              </details>
            </div>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
