"use client";

import { useActionState } from "react";
import { cancelShopOrder, markShopOrderPaid, saveShopOrderNote, setShopOrderPrice, setShopOrderStatus } from "@/features/admin/cms/shopActions";
import { initialCmsFormState, type CmsFormState } from "@/features/admin/cms/shared";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { STATUS_LABELS, type OrderStatus } from "@/config/shop";

function Message({ state }: { state: CmsFormState }) {
  if (state.status === "idle") return null;
  return (
    <p role={state.status === "error" ? "alert" : "status"} className={state.status === "error" ? "mt-2 text-sm text-red-700 dark:text-red-400" : "mt-2 text-sm text-green-700 dark:text-green-400"}>
      {state.message}
    </p>
  );
}

const box = "rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900";

export function SetPriceForm({ id, current }: { id: string; current: string }) {
  const [state, action, pending] = useActionState(setShopOrderPrice, initialCmsFormState);
  return (
    <form action={action} className={box}>
      <h2 className="font-semibold">1. Set the agreed price</h2>
      <p className="mt-1 text-xs text-foreground/60">Agree the price with the buyer on WhatsApp first. The buyer then sees a pay button on their order page.</p>
      <input type="hidden" name="id" value={id} />
      <label className="mt-3 block text-sm font-medium">
        Total price for this order (GH₵)
        <input name="price" defaultValue={current} inputMode="decimal" required className={fieldClasses} />
      </label>
      <button type="submit" disabled={pending} className={`mt-3 ${primaryButtonClasses}`}>
        {pending ? "Saving…" : "Save price"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function MarkPaidForm({ id, suggested }: { id: string; suggested: string }) {
  const [state, action, pending] = useActionState(markShopOrderPaid, initialCmsFormState);
  return (
    <form action={action} className={box}>
      <h2 className="font-semibold">Record a payment by hand</h2>
      <p className="mt-1 text-xs text-foreground/60">For pay on delivery, or money received by MoMo or cash outside the website. Online Paystack payments are recorded automatically.</p>
      <input type="hidden" name="id" value={id} />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium">
          Amount (GH₵)
          <input name="amount" defaultValue={suggested} inputMode="decimal" required className={fieldClasses} />
        </label>
        <label className="block text-sm font-medium">
          Paid by
          <select name="how" required className={fieldClasses}>
            <option value="MoMo">MoMo</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
          </select>
        </label>
      </div>
      <label className="mt-3 block text-sm font-medium">
        MoMo transaction ID or cash note
        <input name="reference" required maxLength={150} className={fieldClasses} />
      </label>
      <button type="submit" disabled={pending} className={`mt-3 ${primaryButtonClasses}`}>
        {pending ? "Saving…" : "Mark paid"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function StatusForm({ id, status, options }: { id: string; status: OrderStatus; options: OrderStatus[] }) {
  const [state, action, pending] = useActionState(setShopOrderStatus, initialCmsFormState);
  return (
    <form action={action} className={box}>
      <h2 className="font-semibold">Progress</h2>
      <input type="hidden" name="id" value={id} />
      <label className="mt-3 block text-sm font-medium">
        Move this order to
        <select name="status" defaultValue={options.includes(status) ? status : options[0]} className={fieldClasses}>
          {options.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending} className={`mt-3 ${primaryButtonClasses}`}>
        {pending ? "Saving…" : "Save progress"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function NoteForm({ id, note }: { id: string; note: string }) {
  const [state, action, pending] = useActionState(saveShopOrderNote, initialCmsFormState);
  return (
    <form action={action} className={box}>
      <h2 className="font-semibold">Private note</h2>
      <input type="hidden" name="id" value={id} />
      <textarea name="note" defaultValue={note} maxLength={2000} rows={3} className={fieldClasses} />
      <button type="submit" disabled={pending} className={`mt-3 ${secondaryButtonClasses}`}>
        {pending ? "Saving…" : "Save note"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function CancelForm({ id, paid }: { id: string; paid: boolean }) {
  const [state, action, pending] = useActionState(cancelShopOrder, initialCmsFormState);
  return (
    <form action={action} className={`${box} border-red-200 dark:border-red-900`}>
      <h2 className="font-semibold text-red-800 dark:text-red-300">Cancel this order</h2>
      <p className="mt-1 text-xs text-foreground/60">
        The items go back into stock. {paid ? "This order is paid: refund the buyer by MoMo yourself." : ""}
      </p>
      <input type="hidden" name="id" value={id} />
      <label className="mt-3 block text-sm font-medium">
        Reason <span className="font-normal text-foreground/60">(optional)</span>
        <input name="reason" maxLength={300} className={fieldClasses} />
      </label>
      <label className="mt-3 block text-sm font-medium">
        Type CANCEL to confirm
        <input name="confirm" required autoCapitalize="characters" className={fieldClasses} />
      </label>
      <button type="submit" disabled={pending} className={`mt-3 ${secondaryButtonClasses} border-red-300 text-red-800 dark:text-red-300`}>
        {pending ? "Cancelling…" : "Cancel order"}
      </button>
      <Message state={state} />
    </form>
  );
}
