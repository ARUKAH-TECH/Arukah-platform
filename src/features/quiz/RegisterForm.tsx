"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { registerSchool } from "@/features/quiz/actions";
import { QUIZ_ROLES } from "@/features/quiz/shared";

const box = "mt-1 w-full rounded-lg border border-black/25 bg-white px-3 py-2.5 text-base text-black";
const card = "flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4";

export function RegisterForm({ link, towns }: { link: string; towns: string[] }) {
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
      <input type="hidden" name="link" value={link} />
      <div className="hidden" aria-hidden="true">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <section className={card}>
        <h2 className="font-bold text-[#0b1f5c]">1. Your school</h2>
        <label className="text-sm font-semibold">
          Town
          <select name="town" required defaultValue="" className={box}>
            <option value="" disabled>
              Choose your town
            </option>
            {towns.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <p className="text-sm text-black/70">If your town is not on the list, this year&apos;s event does not cover it.</p>
        <label className="text-sm font-semibold">
          Full name of school
          <input name="school_name" required minLength={3} maxLength={120} className={box} />
        </label>
        <label className="text-sm font-semibold">
          Landmark or road (if any)
          <input name="landmark" maxLength={120} placeholder="Off the Barekese road" className={box} />
        </label>
      </section>

      <section className={card}>
        <h2 className="font-bold text-[#0b1f5c]">2. Headteacher and teacher</h2>
        <label className="text-sm font-semibold">
          Headteacher&apos;s full name
          <input name="head_name" required minLength={3} maxLength={100} className={box} />
        </label>
        <label className="text-sm font-semibold">
          Headteacher&apos;s phone
          <input name="head_phone" type="tel" required maxLength={20} className={box} />
        </label>
        <label className="text-sm font-semibold">
          Accompanying teacher&apos;s full name
          <input name="teacher_name" required minLength={3} maxLength={100} className={box} />
        </label>
        <label className="text-sm font-semibold">
          Accompanying teacher&apos;s phone
          <input name="teacher_phone" type="tel" required maxLength={20} className={box} />
        </label>
      </section>

      <section className={card}>
        <h2 className="font-bold text-[#0b1f5c]">3. Your learners</h2>
        <p className="text-sm text-black/70">Three learners take part as a team in the questions and the practical tasks. The reserve steps in if one of them cannot come.</p>
        {QUIZ_ROLES.map((role, i) => (
          <fieldset key={role} className="grid grid-cols-[1fr_7rem] gap-2">
            <legend className="text-sm font-semibold">{role}</legend>
            <input name={`learner_${i}`} required minLength={3} maxLength={100} placeholder="Full name" aria-label={`${role}: full name`} className={box} />
            <select name={`class_${i}`} required defaultValue="" aria-label={`${role}: class`} className={box}>
              <option value="" disabled>
                Class
              </option>
              <option>JHS 1</option>
              <option>JHS 2</option>
              <option>JHS 3</option>
            </select>
          </fieldset>
        ))}
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" value="yes" required className="mt-0.5 h-5 w-5 shrink-0" />
          <span>We have written consent from each learner&apos;s parent or guardian, including for event photos and videos, and for a photo medal if our team wins.</span>
        </label>
      </section>

      <p className="text-sm text-black/70">We use these details only to run this event. Only the organiser and anyone holding your acceptance letter can see them.</p>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}
      <button disabled={busy} className="rounded-full bg-[#0b1f5c] px-6 py-3.5 font-bold text-white disabled:opacity-60">
        {busy ? "Registering…" : "Register our school"}
      </button>
    </form>
  );
}
