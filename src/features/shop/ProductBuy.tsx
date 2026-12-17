"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { addToShopBasket } from "@/features/shop/basket";
import { sendCustomRequest, getUploadSlot } from "@/features/shop/actions";
import { ContactFields, contactFromForm, inputClasses } from "@/features/shop/ContactFields";
import { createClient } from "@/lib/supabase/browser";
import { IMAGE_PICKER_ACCEPT, resize } from "@/lib/resizeImage";
import { DELIVERY_NOTE, formatCedis } from "@/config/shop";

interface Props {
  product: {
    id: string;
    kind: "ready" | "custom";
    name: string;
    priceGhs: number | null;
    sizes: string[];
    colours: string[];
    stock: number;
    soldOut: boolean;
    photo: string | null;
  };
}

function Choices({ sizes, colours, size, colour, setSize, setColour }: {
  sizes: string[];
  colours: string[];
  size: string;
  colour: string;
  setSize: (v: string) => void;
  setColour: (v: string) => void;
}) {
  return (
    <>
      {sizes.length > 0 && (
        <label className="block text-sm font-medium">
          Size
          <select value={size} onChange={(e) => setSize(e.target.value)} required className={inputClasses}>
            <option value="">Choose a size</option>
            {sizes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      )}
      {colours.length > 0 && (
        <label className="block text-sm font-medium">
          Colour
          <select value={colour} onChange={(e) => setColour(e.target.value)} required className={inputClasses}>
            <option value="">Choose a colour</option>
            {colours.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

export function ProductBuy({ product }: Props) {
  const [size, setSize] = useState("");
  const [colour, setColour] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState("");

  if (product.kind === "custom") return <CustomRequest product={product} />;

  if (product.soldOut) {
    return <p className="rounded-xl bg-black/5 p-4 text-center font-semibold dark:bg-white/10">Sold out</p>;
  }

  const max = Math.min(50, product.stock);

  function add() {
    setError("");
    if (product.sizes.length && !size) return setError("Choose a size.");
    if (product.colours.length && !colour) return setError("Choose a colour.");
    addToShopBasket({
      productId: product.id,
      name: product.name,
      size,
      colour,
      unitPrice: product.priceGhs ?? 0,
      quantity,
      photo: product.photo,
    });
    setAdded(true);
  }

  return (
    <div className="flex flex-col gap-3">
      <Choices sizes={product.sizes} colours={product.colours} size={size} colour={colour} setSize={setSize} setColour={setColour} />
      <label className="block text-sm font-medium">
        Quantity
        <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className={inputClasses}>
          {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {product.stock <= 5 && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">Only {product.stock} left.</p>}
      {error && (
        <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <button type="button" onClick={add} className="rounded-full bg-brand-primary px-6 py-3 font-semibold text-brand-on-primary">
        Add to basket
      </button>
      {added && (
        <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-100">
          Added to your basket.{" "}
          <Link href="/classic/basket" className="font-semibold underline">
            Go to basket and checkout
          </Link>
        </p>
      )}
    </div>
  );
}

function CustomRequest({ product }: Props) {
  const [size, setSize] = useState("");
  const [colour, setColour] = useState("");
  const [upload, setUpload] = useState<{ path: string; preview: string } | null>(null);
  const [uploadStep, setUploadStep] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  async function pickPhoto() {
    const file = fileInput.current?.files?.[0];
    if (!file) return;
    setError("");
    setUploadStep("Preparing the photo…");
    try {
      const { blob } = await resize(file, 1600, 0.85);
      if (blob.size > 3 * 1024 * 1024) throw new Error("This photo is too large. Choose a smaller one.");
      setUploadStep("Uploading…");
      const slot = await getUploadSlot();
      if (!slot.ok) throw new Error(slot.message);
      const { error: upError } = await createClient()
        .storage.from("shop-uploads")
        .uploadToSignedUrl(slot.path, slot.token, blob, { contentType: "image/webp" });
      if (upError) throw new Error("The photo couldn't be uploaded. Try again, or send it on WhatsApp.");
      setUpload({ path: slot.path, preview: URL.createObjectURL(blob) });
      setUploadStep("");
    } catch (e) {
      setUploadStep("");
      setError(e instanceof Error ? e.message : "The photo couldn't be uploaded.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function submit(form: FormData) {
    setError("");
    if (product.sizes.length && !size) return setError("Choose a size.");
    if (product.colours.length && !colour) return setError("Choose a colour.");
    startTransition(async () => {
      const result = await sendCustomRequest({
        contact: contactFromForm(form),
        productId: product.id,
        quantity: Number(form.get("quantity") ?? 1),
        size,
        colour,
        printText: String(form.get("printText") ?? ""),
        uploadPath: upload?.path ?? null,
        website: String(form.get("website") ?? ""),
      });
      if (result.ok) window.location.assign(result.next);
      else setError(result.message);
    });
  }

  return (
    <form action={submit} className="flex flex-col gap-3">
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
        This item is made for you. Send your request, then we agree the price with you on WhatsApp. You pay online after that, and we start work once payment is confirmed. No pay on delivery for custom items.
      </p>
      <Choices sizes={product.sizes} colours={product.colours} size={size} colour={colour} setSize={setSize} setColour={setColour} />
      <label className="block text-sm font-medium">
        Quantity
        <input name="quantity" type="number" min={1} max={50} defaultValue={1} required inputMode="numeric" className={inputClasses} />
      </label>
      <label className="block text-sm font-medium">
        Name or message to print <span className="font-normal text-foreground/60">(optional)</span>
        <textarea name="printText" maxLength={500} rows={2} className={inputClasses} />
      </label>
      <div className="text-sm">
        <p className="font-medium">
          Photo or logo <span className="font-normal text-foreground/60">(optional, images only)</span>
        </p>
        <input ref={fileInput} type="file" accept={IMAGE_PICKER_ACCEPT} onChange={pickPhoto} className="hidden" />
        {upload ? (
          <div className="mt-2 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={upload.preview} alt="Your photo" className="h-16 w-16 rounded-lg object-cover" />
            <button type="button" onClick={() => setUpload(null)} className="text-sm font-semibold underline">
              Remove photo
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={Boolean(uploadStep)}
            className="mt-2 rounded-full border border-black/15 px-4 py-2 text-sm font-medium dark:border-white/15"
          >
            {uploadStep || "Choose a photo"}
          </button>
        )}
      </div>
      <ContactFields />
      <p className="text-xs text-foreground/70">{DELIVERY_NOTE}</p>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending || Boolean(uploadStep)} className="rounded-full bg-brand-primary px-6 py-3 font-semibold text-brand-on-primary disabled:opacity-50">
        {pending ? "Sending…" : "Send order request"}
      </button>
      {product.priceGhs != null && <p className="text-xs text-foreground/60">Prices start from about {formatCedis(product.priceGhs)}. The final price is agreed on WhatsApp.</p>}
    </form>
  );
}
