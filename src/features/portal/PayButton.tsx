"use client";

import { useState } from "react";
import { payBill } from "@/features/portal/actions";

/** Opens Paystack (Mobile Money or card) for the balance of one bill. */
export function PayButton({ billId, studentId, label }: { billId: string; studentId: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const r = await payBill(billId, studentId);
            if (r.ok) {
              window.location.href = r.url;
              return;
            }
            setError(r.message);
          } catch {
            setError("Payment couldn't be started. Please try again.");
          }
          setBusy(false);
        }}
        className="rounded-full bg-[#0d2a5c] px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
      >
        {busy ? "Opening…" : label}
      </button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
