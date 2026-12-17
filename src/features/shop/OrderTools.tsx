"use client";

import { useState, useTransition } from "react";
import { lookupShopOrder, payShopOrder } from "@/features/shop/actions";
import { inputClasses } from "@/features/shop/ContactFields";

export function PayOrderButton({ reference, accessKey, label }: { reference: string; accessKey: string; label: string }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError("");
            const result = await payShopOrder(reference, accessKey);
            if (result.ok) window.location.assign(result.next);
            else setError(result.message);
          })
        }
        className="w-full rounded-full bg-brand-primary px-6 py-3 font-semibold text-brand-on-primary disabled:opacity-50"
      >
        {pending ? "Opening secure payment…" : label}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <p className="mt-2 text-xs opacity-70">Mobile Money or card, secured by Paystack, in Ghana cedis.</p>
    </div>
  );
}

export function OrderLookup() {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <form
      action={(form) =>
        startTransition(async () => {
          setError("");
          const result = await lookupShopOrder(String(form.get("reference") ?? ""), String(form.get("phone") ?? ""));
          if (result.ok) window.location.assign(result.next);
          else setError(result.message);
        })
      }
      className="flex flex-col gap-3"
    >
      <label className="block text-sm font-medium">
        Order number
        <input name="reference" required maxLength={12} placeholder="AC-XXXXXX" autoCapitalize="characters" className={inputClasses} />
      </label>
      <label className="block text-sm font-medium">
        Phone number used for the order
        <input name="phone" required type="tel" inputMode="tel" maxLength={40} className={inputClasses} />
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="rounded-full bg-brand-primary px-6 py-3 font-semibold text-brand-on-primary disabled:opacity-50">
        {pending ? "Finding…" : "Open my order"}
      </button>
    </form>
  );
}
