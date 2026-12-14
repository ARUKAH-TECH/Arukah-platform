"use client";

import { useState, type InputHTMLAttributes } from "react";

/** A password box with a 👁 Show / Hide button (owner, 14 Dec 2026), so people can check what they typed. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative block">
      <input {...props} type={show ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${props.className ?? ""} pr-20`} />
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          setShow((v) => !v);
        }}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="absolute inset-y-0 right-1 my-auto h-9 rounded-lg px-2 text-xs font-bold text-[#0b3d91] hover:bg-black/5 dark:text-sky-300 dark:hover:bg-white/10"
      >
        {show ? "🙈 Hide" : "👁 Show"}
      </button>
    </span>
  );
}
