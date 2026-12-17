"use client";

export const inputClasses =
  "mt-1 w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-primary-text dark:border-white/15 dark:bg-zinc-900";

/** Name, WhatsApp number, town, bus station or courier, note. Nothing more is asked. */
export function ContactFields() {
  return (
    <div className="flex flex-col gap-3">
      <label className="block text-sm font-medium">
        Your name
        <input name="name" required maxLength={150} autoComplete="name" className={inputClasses} />
      </label>
      <label className="block text-sm font-medium">
        Phone (WhatsApp)
        <input name="phone" required type="tel" inputMode="tel" maxLength={40} autoComplete="tel" placeholder="e.g. 024 123 4567" className={inputClasses} />
      </label>
      <label className="block text-sm font-medium">
        Town or region
        <input name="town" required maxLength={150} placeholder="e.g. Kumasi, Ashanti" className={inputClasses} />
      </label>
      <label className="block text-sm font-medium">
        Bus station or courier you prefer <span className="font-normal text-foreground/60">(optional)</span>
        <input name="pickup" maxLength={200} placeholder="e.g. STC Kumasi, VIP Accra, or a courier" className={inputClasses} />
      </label>
      <label className="block text-sm font-medium">
        Note <span className="font-normal text-foreground/60">(optional)</span>
        <textarea name="note" maxLength={1000} rows={2} className={inputClasses} />
      </label>
      {/* Spam trap: people don't see or fill this. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
    </div>
  );
}

export function contactFromForm(form: FormData) {
  return {
    name: String(form.get("name") ?? ""),
    phone: String(form.get("phone") ?? ""),
    town: String(form.get("town") ?? ""),
    pickup: String(form.get("pickup") ?? ""),
    note: String(form.get("note") ?? ""),
  };
}
