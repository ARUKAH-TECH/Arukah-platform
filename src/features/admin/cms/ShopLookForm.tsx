"use client";

import { useActionState, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { saveShopLook } from "@/features/admin/cms/shopActions";
import { initialCmsFormState } from "@/features/admin/cms/shared";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { IMAGE_PICKER_ACCEPT, resize } from "@/lib/resizeImage";
import { SHOP_SECTIONS } from "@/config/shop";

type Photo = { path: string; width: number; height: number } | null;
export interface ShopLookValues {
  hero: Photo;
  heroTitle: string;
  heroSubtitle: string;
  sections: Record<string, Photo>;
  custom: Photo;
  videoPath: string | null;
  videoLink: string;
}

const url = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${path}`;

function Slot({ label, hint, photo, onChange, aspect }: { label: string; hint: string; photo: Photo; onChange: (p: Photo) => void; aspect: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick() {
    const file = input.current?.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const { blob, width, height } = await resize(file, 2000, 0.85);
      const path = `shop/${crypto.randomUUID()}.webp`;
      const { error: upError } = await createClient().storage.from("media").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
      if (upError) throw new Error(upError.message);
      onChange({ path, width, height });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-zinc-900">
      <p className="text-sm font-semibold">{label}</p>
      <p className="text-xs text-foreground/60">{hint}</p>
      <div className={`mt-2 overflow-hidden rounded-xl bg-black/5 dark:bg-white/10 ${aspect}`}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url(photo.path)} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1 bg-[#f6efdc] text-xs text-[#8a6410]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/branding/classic/crown.webp" alt="" className="w-16" />
            No photo yet
          </div>
        )}
      </div>
      <input ref={input} type="file" accept={IMAGE_PICKER_ACCEPT} onChange={pick} className="hidden" />
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className={secondaryButtonClasses}>
          {busy ? "Uploading…" : photo ? "Change photo" : "Add photo"}
        </button>
        {photo && (
          <button type="button" onClick={() => onChange(null)} className="text-sm font-semibold text-red-700 dark:text-red-400">
            Remove
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}

export function ShopLookForm({ look }: { look: ShopLookValues }) {
  const [state, action, pending] = useActionState(saveShopLook, initialCmsFormState);
  const [hero, setHero] = useState<Photo>(look.hero);
  const [custom, setCustom] = useState<Photo>(look.custom);
  const [sections, setSections] = useState<Record<string, Photo>>(look.sections);
  const [videoPath, setVideoPath] = useState<string | null>(look.videoPath);
  const [videoStep, setVideoStep] = useState("");
  const videoInput = useRef<HTMLInputElement>(null);

  async function pickVideo() {
    const file = videoInput.current?.files?.[0];
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      setVideoStep("This video is bigger than 50 MB. Trim it or send a smaller copy.");
      return;
    }
    const ext = /webm/i.test(file.type) ? "webm" : /quicktime/i.test(file.type) || /\.mov$/i.test(file.name) ? "mov" : "mp4";
    const type = ext === "webm" ? "video/webm" : ext === "mov" ? "video/quicktime" : "video/mp4";
    setVideoStep("Uploading the video… keep this page open.");
    const path = `packaging/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from("shop-videos").upload(path, file, { contentType: type, cacheControl: "31536000" });
    if (error) {
      setVideoStep(`Upload failed: ${error.message}`);
    } else {
      setVideoPath(path);
      setVideoStep("Video uploaded ✓: now press Save shop look.");
    }
    if (videoInput.current) videoInput.current.value = "";
  }

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="look" value={JSON.stringify({ hero, custom, sections, video: videoPath ? { path: videoPath } : null })} />

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">1. Big banner at the top</h2>
        <Slot label="Banner photo" hint="A wide photo of your best products. Landscape works best." photo={hero} onChange={setHero} aspect="aspect-[16/9]" />
        <label className="block text-sm font-medium">
          Banner heading <span className="font-normal text-foreground/60">(optional)</span>
          <input name="heroTitle" defaultValue={look.heroTitle} maxLength={80} placeholder="Classic, custom and made with care" className={fieldClasses} />
        </label>
        <label className="block text-sm font-medium">
          Banner text <span className="font-normal text-foreground/60">(optional; empty uses the tagline from Page text)</span>
          <textarea name="heroSubtitle" defaultValue={look.heroSubtitle} maxLength={200} rows={2} className={fieldClasses} />
        </label>
      </section>

      <section>
        <h2 className="font-semibold">2. Collection photos</h2>
        <p className="text-xs text-foreground/60">One photo for each collection tile.</p>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
          {SHOP_SECTIONS.map((s) => (
            <Slot
              key={s.id}
              label={`${s.icon} ${s.label}`}
              hint="Portrait or square."
              photo={sections[s.id] ?? null}
              onChange={(p) => setSections((cur) => ({ ...cur, [s.id]: p }))}
              aspect="aspect-[4/5]"
            />
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-semibold">3. Custom orders photo</h2>
        <div className="mt-3 max-w-md">
          <Slot label="Custom orders" hint="For example a printed mug, T-shirt or key holder." photo={custom} onChange={setCustom} aspect="aspect-[4/3]" />
        </div>
      </section>

      <section>
        <h2 className="font-semibold">4. Packaging video</h2>
        <p className="text-xs text-foreground/60">&ldquo;How your order is packed for delivery&rdquo;. Upload a video from your phone (MP4, up to 50 MB), or paste a YouTube or TikTok link.</p>
        <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-zinc-900">
          {videoPath ? (
            <div>
              <video src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/shop-videos/${videoPath}`} controls playsInline className="max-h-72 w-full rounded-xl bg-black" />
              <button type="button" onClick={() => setVideoPath(null)} className="mt-2 text-sm font-semibold text-red-700 dark:text-red-400">
                Remove video
              </button>
            </div>
          ) : (
            <p className="text-sm text-foreground/60">No video uploaded yet.</p>
          )}
          <input ref={videoInput} type="file" accept="video/*" onChange={pickVideo} className="hidden" />
          <button type="button" onClick={() => videoInput.current?.click()} disabled={videoStep.startsWith("Uploading")} className={`${secondaryButtonClasses} self-start`}>
            {videoPath ? "Change video" : "Upload video"}
          </button>
          {videoStep && <p className="text-sm">{videoStep}</p>}
          <label className="block text-sm font-medium">
            Or a YouTube / TikTok link <span className="font-normal text-foreground/60">(used when no video is uploaded)</span>
            <input name="videoLink" defaultValue={look.videoLink} placeholder="https://www.tiktok.com/@…" className={fieldClasses} />
          </label>
        </div>
      </section>

      {state.status !== "idle" && (
        <p role={state.status === "error" ? "alert" : "status"} className={state.status === "error" ? "text-sm text-red-700 dark:text-red-400" : "text-sm text-green-700 dark:text-green-400"}>
          {state.message}
        </p>
      )}
      <div>
        <button type="submit" disabled={pending} className={primaryButtonClasses}>
          {pending ? "Saving…" : "Save shop look"}
        </button>
        <p className="mt-2 text-xs text-foreground/60">Add or change photos, then press Save shop look.</p>
      </div>
    </form>
  );
}
