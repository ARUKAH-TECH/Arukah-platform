"use client";

import { useActionState, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { saveShopProduct } from "@/features/admin/cms/shopActions";
import { initialCmsFormState } from "@/features/admin/cms/shared";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { IMAGE_PICKER_ACCEPT, resize } from "@/lib/resizeImage";
import { SHOP_SECTIONS } from "@/config/shop";

export interface ShopProductValues {
  id: string | null;
  section: string;
  kind: "ready" | "custom";
  name: string;
  description: string;
  price: string;
  sizes: string;
  colours: string;
  stock: string;
  photos: { path: string; width: number; height: number }[];
  visible: boolean;
  sortOrder: number;
  fixedPrice: boolean;
  optionPrices: string;
}

function photoUrl(path: string) {
  if (path.startsWith("/")) return path;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${path}`;
}

/** Custom sections default to custom items; the owner can still choose. */
const CUSTOM_SECTIONS = ["gift_packages", "cups_flasks", "tshirts", "key_holders", "poly_bags"];

export function ShopProductForm({ product, justSaved }: { product: ShopProductValues; justSaved?: boolean }) {
  const [state, formAction, pending] = useActionState(saveShopProduct, initialCmsFormState);
  const [kind, setKind] = useState(product.kind);
  const [photos, setPhotos] = useState(product.photos);
  const [step, setStep] = useState("");
  const [uploadError, setUploadError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const shown = state.status !== "idle" ? state : justSaved ? { status: "saved", message: "Saved." } : null;

  async function upload() {
    const files = Array.from(fileInput.current?.files ?? []).slice(0, 8 - photos.length);
    if (!files.length) return;
    setUploadError("");
    const added: typeof photos = [];
    try {
      for (const [i, file] of files.entries()) {
        setStep(`Uploading photo ${i + 1} of ${files.length}…`);
        const { blob, width, height } = await resize(file, 1400, 0.85);
        const path = `shop/${crypto.randomUUID()}.webp`;
        const { error } = await createClient().storage.from("media").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
        if (error) throw new Error(error.message);
        added.push({ path, width, height });
      }
      setStep("Photos uploaded ✓: now press Save item.");
    } catch (error) {
      setStep("");
      setUploadError(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setPhotos((current) => [...current, ...added].slice(0, 8));
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function move(index: number, by: number) {
    setPhotos((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(Math.max(0, Math.min(next.length, index + by)), 0, item);
      return next;
    });
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {product.id && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="photos" value={JSON.stringify(photos)} />

      <label className="block text-sm font-medium">
        Section
        <select
          name="section"
          defaultValue={product.section}
          required
          onChange={(e) => {
            if (!product.id) setKind(CUSTOM_SECTIONS.includes(e.target.value) ? "custom" : "ready");
          }}
          className={fieldClasses}
        >
          <option value="">Choose a section</option>
          {SHOP_SECTIONS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend className="text-sm font-medium">Type of item</legend>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex gap-2 rounded-xl border border-black/15 p-3 text-sm dark:border-white/15">
            <input type="radio" name="kind" value="ready" checked={kind === "ready"} onChange={() => setKind("ready")} />
            <span>
              <strong>Ready item</strong>
              <span className="block text-xs text-foreground/60">Fixed price, counted stock. Buyer pays online or on delivery.</span>
            </span>
          </label>
          <label className="flex gap-2 rounded-xl border border-black/15 p-3 text-sm dark:border-white/15">
            <input type="radio" name="kind" value="custom" checked={kind === "custom"} onChange={() => setKind("custom")} />
            <span>
              <strong>Custom item</strong>
              <span className="block text-xs text-foreground/60">Buyer sends a request. You agree the price on WhatsApp. Online payment only.</span>
            </span>
          </label>
        </div>
      </fieldset>

      <label className="block text-sm font-medium">
        Name
        <input name="name" defaultValue={product.name} required maxLength={120} className={fieldClasses} />
      </label>
      <label className="block text-sm font-medium">
        Description <span className="font-normal text-foreground/60">(optional)</span>
        <textarea name="description" defaultValue={product.description} maxLength={1500} rows={4} className={fieldClasses} />
      </label>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          {kind === "ready" ? "Price (GH₵)" : "Starting price (GH₵, optional)"}
          <input name="price" defaultValue={product.price} inputMode="decimal" required={kind === "ready"} className={fieldClasses} />
        </label>
        {kind === "ready" && (
          <label className="block text-sm font-medium">
            Quantity in stock
            <input name="stock" defaultValue={product.stock} inputMode="numeric" required className={fieldClasses} />
            <span className="mt-1 block text-xs font-normal text-foreground/60">At 0 the shop shows “Sold out”.</span>
          </label>
        )}
      </div>

      {kind === "custom" && (
        <div className="rounded-xl border border-black/10 p-3 dark:border-white/10">
          <label className="flex items-start gap-2 text-sm font-medium">
            <input type="checkbox" name="fixedPrice" defaultChecked={product.fixedPrice} className="mt-1" />
            <span>
              Fixed price: the buyer pays straight away
              <span className="block text-xs font-normal text-foreground/60">For packages like the Christmas Gift Package. Leave unticked when you agree the price on WhatsApp.</span>
            </span>
          </label>
          <label className="mt-3 block text-sm font-medium">
            Package prices <span className="font-normal text-foreground/60">(optional, e.g. Standard=225, VIP=352, VVIP=402)</span>
            <input name="optionPrices" defaultValue={product.optionPrices} className={fieldClasses} />
          </label>
        </div>
      )}

      <label className="block text-sm font-medium">
        Sizes <span className="font-normal text-foreground/60">(optional, separate with commas, e.g. 38, 39, 40 or S, M, L)</span>
        <input name="sizes" defaultValue={product.sizes} className={fieldClasses} />
      </label>
      <label className="block text-sm font-medium">
        Colours <span className="font-normal text-foreground/60">(optional, separate with commas)</span>
        <input name="colours" defaultValue={product.colours} className={fieldClasses} />
      </label>

      <div>
        <p className="text-sm font-medium">Photos ({photos.length} of 8). The first photo is the main one.</p>
        <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.path} className="rounded-lg border border-black/10 p-1 dark:border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrl(p.path)} alt="" className="aspect-square w-full rounded object-cover" />
              <div className="mt-1 flex justify-between text-xs">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="px-1 disabled:opacity-30" aria-label="Move left">
                  ◀
                </button>
                <button type="button" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} className="font-semibold text-red-700 dark:text-red-400">
                  Remove
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === photos.length - 1} className="px-1 disabled:opacity-30" aria-label="Move right">
                  ▶
                </button>
              </div>
            </li>
          ))}
        </ul>
        <input ref={fileInput} type="file" accept={IMAGE_PICKER_ACCEPT} multiple onChange={upload} className="hidden" />
        {photos.length < 8 && (
          <button type="button" onClick={() => fileInput.current?.click()} disabled={step.startsWith("Uploading")} className={`mt-3 ${secondaryButtonClasses}`}>
            {step.startsWith("Uploading") ? step : "Add photos"}
          </button>
        )}
        {step && !step.startsWith("Uploading") && <p className="mt-2 text-sm text-green-700 dark:text-green-400">{step}</p>}
        {uploadError && <p className="mt-2 text-sm text-red-700 dark:text-red-400">{uploadError}</p>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="visible" defaultChecked={product.visible} />
          Show in the shop
        </label>
        <label className="block text-sm font-medium">
          Order in its section <span className="font-normal text-foreground/60">(smaller shows first)</span>
          <input name="sortOrder" defaultValue={product.sortOrder} inputMode="numeric" className={fieldClasses} />
        </label>
      </div>

      {shown && (
        <p role={shown.status === "error" ? "alert" : "status"} className={shown.status === "error" ? "text-sm text-red-700 dark:text-red-400" : "text-sm text-green-700 dark:text-green-400"}>
          {shown.message}
        </p>
      )}
      <div>
        <button type="submit" disabled={pending} className={primaryButtonClasses}>
          {pending ? "Saving…" : "Save item"}
        </button>
      </div>
    </form>
  );
}
