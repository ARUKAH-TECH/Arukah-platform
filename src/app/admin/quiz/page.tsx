import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { getQuizEvents, getQuizSchools, isQuizOpen } from "@/server/quiz";
import { removeQuizEvent, removeQuizSchool, setLetterReceived } from "@/features/quiz/actions";
import { EventForm, EventPicker, QrBox } from "@/features/quiz/EventAdmin";
import { kindOf, quizDate, quizNumber } from "@/features/quiz/shared";

export const metadata: Metadata = { title: "Competitions" };
export const dynamic = "force-dynamic";

const card = "rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900";

export default async function AdminQuizPage({ searchParams }: PageProps<"/admin/quiz">) {
  const admin = await requireAdmin();
  const wanted = (await searchParams).event;
  const events = await getQuizEvents();
  const event = wanted === "new" ? undefined : (events.find((e) => e.id === wanted) ?? events[0]);
  const picker = <EventPicker current={event?.id ?? "new"} events={events.map((e) => ({ id: e.id, label: `${e.name} (${isQuizOpen(e) ? "open" : "closed"})` }))} />;

  if (!event)
    return (
      <AdminShell email={admin.email}>
        <h1 className="text-2xl font-semibold tracking-tight">Competitions</h1>
        {picker}
        <section className={`mt-4 ${card}`}>
          <h2 className="font-semibold">Add a new competition</h2>
          <p className="mt-1 text-sm text-foreground/70">It gets its own private link, QR code and list. You can change the details later.</p>
          <EventForm key="new" />
        </section>
      </AdminShell>
    );

  const schools = await getQuizSchools(event.id);
  const k = kindOf(event.kind);
  const org = k.org.toLowerCase();
  const orgs = k.orgs.toLowerCase();
  const path = `/quiz/${event.link_token}`;

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">Competitions</h1>
      {picker}
      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className={card}>
          <p className="text-xs text-foreground/60">Registration</p>
          <p className="text-lg font-bold">{isQuizOpen(event) ? "Open" : "Closed"}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-foreground/60">{k.orgs}</p>
          <p className="text-lg font-bold">{event.places ? `${schools.length} of ${event.places}` : schools.length}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-foreground/60">Letters received</p>
          <p className="text-lg font-bold">{schools.filter((x) => x.letter_received_at).length}</p>
        </div>
      </div>
      {event.places !== null && schools.length > event.places && (
        <p className="mt-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-950">
          More {orgs} have registered than your {event.places} places. Decide whether to hold a short test first or accept every {org} that returns its letter.
        </p>
      )}

      <section className={`mt-4 ${card}`}>
        <h2 className="font-semibold">Private link for the invitation letter</h2>
        <a href={path} target="_blank" className="mt-1 block break-all text-sm underline">
          zivarukah.com{path}
        </a>
        <QrBox url={`https://zivarukah.com${path}`} file={event.code} />
      </section>

      <details className={`mt-4 ${card}`} open={!event.is_open}>
        <summary className="cursor-pointer font-semibold">Details and settings</summary>
        <EventForm key={event.id} event={event} locked={schools.length > 0} />
        {schools.length === 0 && (
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-red-700">Delete this competition</summary>
            <form action={removeQuizEvent} className="mt-2">
              <input type="hidden" name="id" value={event.id} />
              <p>Its private link and QR code will stop working for good.</p>
              <button className="mt-2 rounded-full bg-red-700 px-4 py-2 font-semibold text-white">Yes, delete it</button>
            </form>
          </details>
        )}
      </details>

      <h2 className="mt-8 text-lg font-semibold">Registered {orgs}</h2>
      <ul className="mt-3 flex flex-col gap-3">
        {schools.length === 0 && <li className="text-sm text-foreground/60">No {org} has registered yet.</li>}
        {schools.map((x) => (
          <li key={x.id} className={card}>
            <p className="font-semibold">{x.school_name}</p>
            <p className="text-sm text-foreground/70">
              {quizNumber(event.code, x.event_no)} · {x.town}
              {x.landmark ? `, ${x.landmark}` : ""} · {quizDate(x.created_at)}
            </p>
            <p className="mt-2 text-sm">
              {k.head}: {x.head_name}, <a href={`tel:${x.head_phone}`} className="underline">{x.head_phone}</a>
              <br />
              {k.teacher}: {x.teacher_name}, <a href={`tel:${x.teacher_phone}`} className="underline">{x.teacher_phone}</a>
            </p>
            <p className="mt-2 text-sm">{x.learners.map((l) => `${l.role}: ${l.name}${l.class_level ? ` (${l.class_level})` : ""}`).join("; ")}</p>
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
