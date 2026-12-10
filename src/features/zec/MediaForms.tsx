"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { uploadTicket } from "@/features/zec/bankActions";
import { attachMedia, detachMedia, registerMedia } from "@/features/zec/mediaActions";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";

/** Uploads a picture into the media library with its source, owner and permission. */
export function MediaUploader({ subjects }: { subjects: { id: string; name: string }[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const file = f.get("file") as File | null;
    if (!file || !file.size) return setMsg("Choose a picture.");
    if (file.size > 8 * 1024 * 1024) return setMsg("The picture is too big (more than 8 MB).");
    setBusy(true);
    setMsg("Uploading…");
    const t = await uploadTicket("image", file.name);
    if ("error" in t) return setBusy(false), setMsg(t.error);
    const { error } = await createClient().storage.from("zec-files").uploadToSignedUrl(t.path, t.token, file);
    if (error) return setBusy(false), setMsg("Upload failed. Try again.");
    const r = await registerMedia({
      path: t.path,
      title: String(f.get("title") ?? ""),
      subjectId: String(f.get("subject") ?? ""),
      source: String(f.get("source") ?? ""),
      owner: String(f.get("owner") ?? ""),
      permission: String(f.get("permission") ?? ""),
      ai: f.get("ai") === "on",
    });
    setBusy(false);
    if (r.error) return setMsg(r.error);
    setMsg("Added. Check it and approve it below before learners can see it.");
    (e.target as HTMLFormElement).reset();
    router.refresh();
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-2 sm:grid-cols-2">
      <label className="text-sm sm:col-span-2">
        Picture (PNG, JPG or WEBP)
        <input name="file" type="file" accept="image/png,image/jpeg,image/webp" required className={fieldClasses} />
      </label>
      <label className="text-sm">
        Title
        <input name="title" maxLength={160} placeholder="Parts of a flower" className={fieldClasses} />
      </label>
      <label className="text-sm">
        Subject
        <select name="subject" className={fieldClasses}>
          <option value="">Any</option>
          {subjects.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Source (required)
        <input name="source" required maxLength={200} placeholder="Drawn by ZEC / teacher's own / textbook (with permission)" className={fieldClasses} />
      </label>
      <label className="text-sm">
        Owner
        <input name="owner" maxLength={200} placeholder="ZIVARUKAH / teacher's name / publisher" className={fieldClasses} />
      </label>
      <label className="text-sm sm:col-span-2">
        Permission to use
        <input name="permission" maxLength={300} placeholder="Our own work / written permission from … / free licence" className={fieldClasses} />
      </label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="ai" className="h-5 w-5" /> Made with AI (must be checked for correctness before approval)
      </label>
      {msg && <p className="text-sm sm:col-span-2">{msg}</p>}
      <button disabled={busy} className={`${primaryButtonClasses} justify-self-start`}>
        {busy ? "Uploading…" : "Add to the library"}
      </button>
    </form>
  );
}

type Lib = { id: string; title: string; status: string; url: string | null };
type Att = { media_id: string; caption: string; option_index: number | null; title: string; status: string; url: string | null };

/** Pictures attached to one question: question pictures and picture answer options. */
export function QuestionPictures({ questionId, attached, library }: { questionId: string; attached: Att[]; library: Lib[] }) {
  const router = useRouter();
  const [pick, setPick] = useState("");
  const [caption, setCaption] = useState("");
  const [opt, setOpt] = useState("");
  const [msg, setMsg] = useState("");
  async function attach() {
    const r = await attachMedia({ questionId, mediaId: pick, caption, optionIndex: opt === "" ? null : Number(opt) });
    setMsg(r.error ?? r.ok ?? "");
    if (!r.error) {
      setPick("");
      setCaption("");
      setOpt("");
      router.refresh();
    }
  }
  return (
    <div className="flex flex-col gap-2 text-sm">
      {attached.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {attached.map((a) => (
            <li key={a.media_id} className="w-36">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {a.url && <img src={a.url} alt={a.title} className="h-24 w-36 rounded border object-contain" />}
              <p className="text-xs">
                {a.option_index !== null ? `Option ${String.fromCharCode(65 + a.option_index)}` : "Question picture"} · {a.status}
                {a.caption && ` · ${a.caption}`}
              </p>
              <button type="button" onClick={async () => (await detachMedia(questionId, a.media_id), router.refresh())} className="text-xs text-red-700 underline">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label>
          From the library
          <select value={pick} onChange={(e) => setPick(e.target.value)} className={fieldClasses}>
            <option value="">Choose a picture</option>
            {library.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title || "Untitled"} ({m.status})
              </option>
            ))}
          </select>
        </label>
        <label>
          Use as
          <select value={opt} onChange={(e) => setOpt(e.target.value)} className={fieldClasses}>
            <option value="">Question picture</option>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <option key={i} value={i}>
                Answer option {String.fromCharCode(65 + i)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Caption
          <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} className={fieldClasses} />
        </label>
        <button type="button" disabled={!pick} onClick={() => void attach()} className={secondaryButtonClasses}>
          Attach
        </button>
      </div>
      {msg && <p>{msg}</p>}
      <p className="text-xs text-foreground/60">Learners see only approved pictures. Add new pictures in More → Media library.</p>
    </div>
  );
}
