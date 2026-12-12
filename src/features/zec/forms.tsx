"use client";

import { HEARD_FROM } from "@/features/zec/heardFrom";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { changePassword, checkStatus, login, lookupInvite, recover, register, saveMyName, type FormState } from "@/features/zec/actions";

export const field =
  "mt-1 w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-base outline-none focus:border-[#0b3d91] dark:border-white/15 dark:bg-zinc-900";
export const button =
  "inline-flex w-full items-center justify-center rounded-full bg-[#0b3d91] px-5 py-3 text-base font-semibold text-white hover:bg-[#09306f] disabled:opacity-60";

function Problem({ state }: { state: FormState }) {
  return state?.error ? (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
      {state.error}
    </p>
  ) : null;
}

function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-semibold">
      {children}
    </label>
  );
}

export function LoginForm() {
  const [state, action, busy] = useActionState(login, undefined);
  // Signs in by itself as soon as the ID and the correct password are typed (owner, 12 Dec 2026):
  // a short pause after typing tries the password quietly; a wrong one shows nothing until Sign in is pressed.
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tried = useRef("");
  const [checking, setChecking] = useState(false);
  function autoTry() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const form = formRef.current;
      if (!form) return;
      const fd = new FormData(form);
      const id = String(fd.get("ziva") ?? "").trim();
      const pw = String(fd.get("password") ?? "");
      if (id.length < 3 || pw.length < 4 || tried.current === `${id}\u0000${pw}`) return;
      tried.current = `${id}\u0000${pw}`;
      fd.set("auto", "1");
      setChecking(true);
      // A correct password ends in a redirect to the portal (handled by Next.js inside the transition).
      startTransition(async () => {
        await login(undefined, fd);
        setChecking(false);
      });
    }, 700);
  }
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <div>
        <Label htmlFor="ziva">ZEC ID (learners) or email (teachers)</Label>
        <input id="ziva" name="ziva" required autoComplete="username" autoCapitalize="none" placeholder="ZEC/26/PS/0001 or name@gmail.com" onChange={autoTry} className={field} />
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <input id="password" name="password" type="password" required autoComplete="current-password" onChange={autoTry} className={field} />
        {checking && <p className="mt-1 text-xs text-foreground/60">Checking…</p>}
      </div>
      <Problem state={state} />
      <button type="submit" disabled={busy} className={button}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-sm">
        <Link href="/zec/recover" className="underline">
          Forgot your password?
        </Link>
        <span className="block text-xs text-foreground/60">Teachers: ask ZIVA to reset your password.</span>
      </p>
    </form>
  );
}

export function RegisterForm({ classes, code: linkCode = "" }: { classes: { id: string; name: string }[]; code?: string }) {
  const [state, action, busy] = useActionState(register, undefined);
  const [schoolName, setSchoolName] = useState("");
  const [inviter, setInviter] = useState<{ ok: boolean; text: string; askLocation?: boolean } | null>(null);
  // A shared link (…/zec/register?code=XYZ) fills in the code and shows who invited them.
  useEffect(() => {
    if (linkCode) void lookupInvite(linkCode).then((r) => setInviter({ ok: r.ok, text: r.ok ? (r.inviter ?? "") : (r.message ?? ""), askLocation: r.askLocation }));
  }, [linkCode]);

  if (state?.ok && state.data?.recovery) {
    return (
      <div className="flex flex-col gap-4 text-center">
        <p className="text-4xl" aria-hidden="true">
          ✅
        </p>
        <h2 className="text-xl font-bold">Welcome to ZEC!</h2>
        <p>Your ZEC ID (your index number) is:</p>
        <p className="rounded-xl bg-[#0b3d91]/10 px-4 py-3 font-mono text-2xl font-bold tracking-wider">{state.ok}</p>
        <p>Your recovery code (use it if you forget your password):</p>
        <p className="rounded-xl bg-amber-50 px-4 py-3 font-mono text-xl font-bold tracking-wider text-amber-950">{state.data.recovery}</p>
        <p className="text-sm">
          <strong>Write both down now.</strong> The recovery code is shown only once. Sign in with your ZEC ID and the password you chose.
        </p>
        {state.data.free === "1" ? (
          <p className="text-sm text-green-800">You joined with a free code before fees start: there is no monthly fee for you.</p>
        ) : state.data.feesFrom ? (
          <p className="text-sm text-green-800">ZEC is free until {state.data.feesFrom}. From then a monthly fee is paid on your dashboard.</p>
        ) : state.data.payNow === "1" ? (
          <p className="text-sm text-foreground/75">Before your first examination, pay the monthly fee on your dashboard.</p>
        ) : (
          <p className="text-sm text-green-800">✅ Free Access</p>
        )}
        <Link href="/zec" className={button}>
          Sign in now
        </Link>
      </div>
    );
  }

  if (state?.ok) {
    return (
      <div className="flex flex-col gap-4 text-center">
        <p className="text-4xl" aria-hidden="true">
          ✅
        </p>
        <h2 className="text-xl font-bold">Registration received</h2>
        <p>Your application number is:</p>
        <p className="rounded-xl bg-[#0b3d91]/10 px-4 py-3 font-mono text-2xl font-bold tracking-wider">{state.ok}</p>
        <p className="text-sm">
          <strong>Write it down now.</strong> Use it with your password on the status page to get your ZEC ID.
        </p>
        <Link href="/zec/status" className={button}>
          Get my ZEC ID
        </Link>
      </div>
    );
  }

  async function check(code: string) {
    if (!code.trim()) return setInviter(null);
    const r = await lookupInvite(code);
    setInviter({ ok: r.ok, text: r.ok ? (r.inviter ?? "") : (r.message ?? ""), askLocation: r.askLocation });
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <div>
        <Label htmlFor="full_name">Your full name</Label>
        <input id="full_name" name="full_name" required minLength={3} maxLength={100} autoComplete="name" defaultValue={state?.data?.full_name} className={field} />
        <p className="mt-1 text-xs text-foreground/60">Private: only you and the ZEC Director see your name. Results and rankings show your ZEC ID only.</p>
      </div>
      <div>
        <Label htmlFor="school">School name</Label>
        <input id="school" name="school" required maxLength={120} defaultValue={state?.data?.school} onChange={(e) => setSchoolName(e.target.value)} className={field} />
      </div>
      <div>
        <Label htmlFor="class">Class</Label>
        <select id="class" name="class" required defaultValue={state?.data?.class ?? ""} className={field}>
          <option value="" disabled>
            Choose your class
          </option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="code">Invitation code</Label>
        <input
          id="code"
          name="code"
          required
          autoCapitalize="characters"
          defaultValue={state?.data?.code ?? linkCode}
          onBlur={(e) => void check(e.target.value)}
          className={`${field} uppercase`}
        />
      </div>
      <div>
        <p className="text-sm font-semibold">Who invited you?</p>
        <p
          className={`mt-1 rounded-lg border px-3 py-2.5 text-sm ${
            inviter?.ok ? "border-green-600/40 bg-green-50 text-green-900 dark:bg-green-950/30 dark:text-green-200" : "border-black/10 text-foreground/60 dark:border-white/10"
          }`}
          aria-live="polite"
        >
          {inviter ? inviter.text : "Filled in from your invitation code"}
        </p>
      </div>
      {(inviter?.askLocation || state?.data?.location || /paradis/i.test(schoolName || state?.data?.school || "")) && (
        <div>
          <Label htmlFor="location">Where is your school? (town and city)</Label>
          <input id="location" name="location" required maxLength={120} defaultValue={state?.data?.location} className={field} />
        </div>
      )}
      <div>
        <Label htmlFor="password">Choose a password</Label>
        <input id="password" name="password" type="password" required minLength={4} autoComplete="new-password" className={field} />
      </div>
      <div>
        <Label htmlFor="confirm">Type the password again</Label>
        <input id="confirm" name="confirm" type="password" required minLength={4} autoComplete="new-password" className={field} />
      </div>
      <label className="text-sm font-semibold">
        Where did you hear about ZEC?
        <select name="heard_from" required defaultValue="" className={field}>
          <option value="" disabled>
            Choose one
          </option>
          {HEARD_FROM.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-start gap-3 rounded-lg border border-black/10 p-3 text-sm dark:border-white/10">
        <input type="checkbox" name="consent" value="yes" required className="mt-1 h-5 w-5" />
        <span>My parent or guardian agrees to my registration with ZIVA EXAMINATION CONSULT.</span>
      </label>
      <p className="text-xs text-foreground/60">We do not ask for your name, phone number or email. Your ZEC ID will be your index number.</p>
      <Problem state={state} />
      <button type="submit" disabled={busy} className={button}>
        {busy ? "Sending…" : "Send my application"}
      </button>
    </form>
  );
}

export function StatusForm() {
  const [state, action, busy] = useActionState(checkStatus, undefined);
  if (state?.ok === "approved" || state?.ok === "suspended") {
    return (
      <div className="flex flex-col gap-4 text-center">
        <p className="text-4xl" aria-hidden="true">
          🎉
        </p>
        <h2 className="text-xl font-bold">{state.ok === "approved" ? "You have been approved" : "Your account is suspended"}</h2>
        <p>Your ZEC ID (your index number) is:</p>
        <p className="rounded-xl bg-[#0b3d91]/10 px-4 py-3 font-mono text-2xl font-bold tracking-wider">{state.data?.ziva}</p>
        {state.data?.recovery && (
          <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-left text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
            <p className="font-bold">Your personal recovery code</p>
            <p className="my-2 text-center font-mono text-xl font-bold tracking-wider">{state.data.recovery}</p>
            <p>Write it down and keep it safe. If you forget your password, this code lets you set a new one. It is shown only once.</p>
          </div>
        )}
        {state.ok === "approved" && (
          <Link href="/zec" className={button}>
            Sign in with my ZEC ID
          </Link>
        )}
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.ok === "pending" && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          ⏳ <strong>Pending.</strong> Your application is waiting for approval. Please check again later.
        </p>
      )}
      {state?.ok === "rejected" && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
          <strong>Rejected.</strong> {state.data?.reason || "Your application was not approved."}
        </p>
      )}
      <div>
        <Label htmlFor="application">Application number</Label>
        <input id="application" name="application" required placeholder="ZEC-AB12CD" className={`${field} uppercase`} />
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className={field} />
      </div>
      <Problem state={state} />
      <button type="submit" disabled={busy} className={button}>
        {busy ? "Checking…" : "Check status"}
      </button>
    </form>
  );
}

export function RecoverForm() {
  const [state, action, busy] = useActionState(recover, undefined);
  if (state?.ok === "reset") {
    return (
      <div className="flex flex-col gap-4 text-center">
        <h2 className="text-xl font-bold">Password changed</h2>
        <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-left text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="font-bold">Your NEW recovery code</p>
          <p className="my-2 text-center font-mono text-xl font-bold tracking-wider">{state.data?.recovery}</p>
          <p>Your old recovery code no longer works. Write this one down and keep it safe.</p>
        </div>
        <Link href="/zec" className={button}>
          Sign in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <div>
        <Label htmlFor="ziva">ZEC ID</Label>
        <input id="ziva" name="ziva" required placeholder="ZEC/26/0001" className={field} />
      </div>
      <div>
        <Label htmlFor="recovery">Recovery code</Label>
        <input id="recovery" name="recovery" required placeholder="ABCD-EFGH-JKLM" className={`${field} uppercase`} />
      </div>
      <div>
        <Label htmlFor="password">New password</Label>
        <input id="password" name="password" type="password" required minLength={4} autoComplete="new-password" className={field} />
      </div>
      <div>
        <Label htmlFor="confirm">Type the new password again</Label>
        <input id="confirm" name="confirm" type="password" required minLength={4} autoComplete="new-password" className={field} />
      </div>
      <Problem state={state} />
      <button type="submit" disabled={busy} className={button}>
        {busy ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, busy] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <div>
        <Label htmlFor="current">Current password</Label>
        <input id="current" name="current" type="password" required autoComplete="current-password" className={field} />
      </div>
      <div>
        <Label htmlFor="password">New password</Label>
        <input id="password" name="password" type="password" required minLength={4} autoComplete="new-password" className={field} />
      </div>
      <div>
        <Label htmlFor="confirm">Type the new password again</Label>
        <input id="confirm" name="confirm" type="password" required minLength={4} autoComplete="new-password" className={field} />
      </div>
      <Problem state={state} />
      {state?.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900 dark:bg-green-950/30 dark:text-green-200">{state.ok}</p>}
      <button type="submit" disabled={busy} className={button}>
        {busy ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

/** Learner adds or corrects their private full name. */
export function MyNameForm({ current, next }: { current: string; next?: "home" }) {
  const [state, action, busy] = useActionState(saveMyName, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      {next && <input type="hidden" name="next" value={next} />}
      <input name="full_name" required minLength={3} maxLength={100} autoComplete="name" defaultValue={current} placeholder="First name and surname" className={field} />
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-800">✅ {state.ok}</p>}
      <button disabled={busy} className="self-start rounded-full bg-[#0b3d91] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {busy ? "Saving…" : current ? "Save my name" : "Add my name"}
      </button>
      <p className="text-xs text-foreground/60">Only you and the ZEC Director see your name. Results show your ZEC ID only.</p>
    </form>
  );
}
