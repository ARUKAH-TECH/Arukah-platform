"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { registerSchool } from "@/features/quiz/actions";
import { consentText, kindOf, rolesOf } from "@/features/quiz/shared";

const box = "mt-1 w-full rounded-lg border border-black/25 bg-white px-3 py-2.5 text-base text-black";
const card = "flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4";

type FormEvent = { kind: string; link: string; towns: string[]; groups: string[]; team_size: number; reserves: number; photo_medal: boolean };

export function RegisterForm({ event }: { event: FormEvent }) {
  const k = kindOf(event.kind);
  const org = k.org.toLowerCase();
  const groupWord = k.org === "School" ? "Class" : "Age group";
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          const r = await registerSchool(new FormData(e.currentTarget));
          if ("slip" in r) return router.push(`/quiz/letter/${r.slip}`);
          setError(r.error);
        } catch {
          setError("The internet connection failed. Please try again.");
        }
        setBusy(false);
      }}
    >
      <input type="hidden" name="link" value={event.link} />
      <div className="hidden" aria-hidden="true">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <section className={card}>
        <h2 className="font-bold text-[#0b1f5c]">1. Your {org}</h2>
        <label className="text-sm font-semibold">
          Town
          {event.towns.length ? (
            <select name="town" required defaultValue="" className={box}>
              <option value="" disabled>
                Choose your town
              </option>
              {event.towns.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          ) : (
            <input name="town" required minLength={2} maxLength={60} className={box} />
          )}
        </label>
        {event.towns.length > 0 && <p className="text-sm text-black/70">If your town is not on the list, this event does not cover it.</p>}
        <label className="text-sm font-semibold">
          Full name of {org}
          <input name="school_name" required minLength={3} maxLength={120} className={box} />
        </label>
        <label className="text-sm font-semibold">
          Landmark or road (if any)
          <input name="landmark" maxLength={120} placeholder="Off the Barekese road" className={box} />
        </label>
      </section>

      <section className={card}>
        <h2 className="font-bold text-[#0b1f5c]">2. Leaders</h2>
        <label className="text-sm font-semibold">
          {k.head}: full name
          <input name="head_name" required minLength={3} maxLength={100} className={box} />
        </label>
        <label className="text-sm font-semibold">
          {k.head}: phone
          <input name="head_phone" type="tel" required maxLength={20} className={box} />
        </label>
        <label className="text-sm font-semibold">
          {k.teacher}: full name
          <input name="teacher_name" required minLength={3} maxLength={100} className={box} />
        </label>
        <label className="text-sm font-semibold">
          {k.teacher}: phone
          <input name="teacher_phone" type="tel" required maxLength={20} className={box} />
        </label>
      </section>

      <section className={card}>
        <h2 className="font-bold text-[#0b1f5c]">3. Your team</h2>
        <p className="text-sm text-black/70">
          {event.team_size === 1 ? `One ${k.person.toLowerCase()} takes part.` : `${event.team_size} ${k.people} take part as a team.`}
          {event.reserves > 0 && " A reserve steps in if someone cannot come."}
        </p>
        {rolesOf(event).map((role, i) => (
          <fieldset key={role} className={`grid gap-2 ${event.groups.length ? "grid-cols-[1fr_8rem]" : ""}`}>
            <legend className="text-sm font-semibold">{role}</legend>
            <input name={`learner_${i}`} required minLength={3} maxLength={100} placeholder="Full name" aria-label={`${role}: full name`} className={box} />
            {event.groups.length > 0 && (
              <select name={`class_${i}`} required defaultValue="" aria-label={`${role}: ${groupWord.toLowerCase()}`} className={box}>
                <option value="" disabled>
                  {groupWord}
                </option>
                {event.groups.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            )}
          </fieldset>
        ))}
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" value="yes" required className="mt-0.5 h-5 w-5 shrink-0" />
          <span>We have {consentText(event)}</span>
        </label>
      </section>

      <p className="text-sm text-black/70">We use these details only to run this event. Only the organiser and anyone holding your acceptance letter can see them.</p>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}
      <button disabled={busy} className="rounded-full bg-[#0b1f5c] px-6 py-3.5 font-bold text-white disabled:opacity-60">
        {busy ? "Registering…" : `Register our ${org}`}
      </button>
    </form>
  );
}
