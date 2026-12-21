"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "@/features/portal/actions";

const REASONS: Record<string, string> = {
  wrong: "Those details don't match. Check the spelling and the 4 digits, then try again.",
  locked: "Too many wrong tries. Please wait 15 minutes, or ask your teacher to unlock it.",
  missing: "Please fill in both boxes. The code is 4 digits.",
  error: "Sign-in isn't working just now. Please try again in a moment.",
};

export function SignInForm() {
  const router = useRouter();
  const [kind, setKind] = useState<"student" | "parent">("student");
  const [who, setWho] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await signIn(kind, who, pin);
      if (r.ok) {
        router.replace("/students/home");
        router.refresh();
        return;
      }
      setError(REASONS[r.reason] ?? REASONS.error);
    } catch {
      setError(REASONS.error);
    }
    setBusy(false);
  }

  const tab = (k: "student" | "parent", label: string) => (
    <button
      type="button"
      onClick={() => {
        setKind(k);
        setWho("");
        setError("");
      }}
      className={`flex-1 rounded-lg px-3 py-2.5 text-sm font-semibold ${kind === k ? "bg-white text-[#0d2a5c] shadow-sm" : "text-[#6b5e4c]"}`}
      aria-pressed={kind === k}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex gap-1 rounded-xl bg-[#ece3cc] p-1">
        {tab("student", "🎓 Student")}
        {tab("parent", "👨‍👩‍👧 Parent")}
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#0d2a5c]">
        {kind === "student" ? "Your full name" : "Your phone number"}
        <input
          value={who}
          onChange={(e) => setWho(e.target.value)}
          required
          autoComplete={kind === "student" ? "name" : "tel"}
          inputMode={kind === "student" ? "text" : "tel"}
          placeholder={kind === "student" ? "e.g. Kofi Asante" : "e.g. 024 000 0000"}
          className="rounded-xl border border-[#cdbf9f] bg-white px-4 py-3 text-base font-normal text-[#1d1a16] outline-none focus:border-[#0d2a5c]"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#0d2a5c]">
        Your 4-digit code
        <input
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          type="password"
          maxLength={4}
          placeholder="••••"
          className="rounded-xl border border-[#cdbf9f] bg-white px-4 py-3 text-center text-2xl font-bold tracking-[0.6em] text-[#0d2a5c] outline-none focus:border-[#0d2a5c]"
        />
      </label>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button disabled={busy} className="rounded-full bg-[#0d2a5c] px-6 py-3.5 text-base font-bold text-white disabled:opacity-60">
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-xs text-[#6b5e4c]">
        Forgot your code?{" "}
        <a href="https://wa.me/ShepherdJusticeSarpongOduro?text=Hello%20ZIVA%2C%20I%20need%20my%20Students%20Portal%20code." target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0d2a5c] underline">
          Ask on WhatsApp
        </a>
      </p>
    </form>
  );
}
