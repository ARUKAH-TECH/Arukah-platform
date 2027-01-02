"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveQuizEvent } from "@/features/quiz/actions";
import { KINDS, kindOf } from "@/features/quiz/shared";
import { qrMatrix } from "@/features/quiz/qr";
import type { QuizEvent } from "@/server/quiz";
import { field } from "@/features/portal/styles";

/** The dropdown at the top of the page: choose a competition, or add one. */
export function EventPicker({ events, current }: { events: { id: string; label: string }[]; current: string }) {
  const router = useRouter();
  return (
    <label className="mt-4 block text-sm font-semibold">
      Competition
      <select value={current} onChange={(e) => router.push(e.target.value === "new" ? "/admin/quiz?event=new" : `/admin/quiz?event=${e.target.value}`)} className={`mt-1 ${field} text-base`}>
        {events.map((e) => (
          <option key={e.id} value={e.id}>
            {e.label}
          </option>
        ))}
        <option value="new">+ Add a new competition</option>
      </select>
    </label>
  );
}

/** Adds or edits a competition. Choosing a type fills in sensible starting values. */
export function EventForm({ event, locked = false }: { event?: QuizEvent; locked?: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState(event?.kind ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const k = kind ? kindOf(kind) : null;
  const start = event && event.kind === kind ? event : null;

  return (
    <form
      className="mt-4 flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setNote(null);
        try {
          const r = await saveQuizEvent(new FormData(e.currentTarget));
          if ("error" in r) setNote({ ok: false, text: r.error });
          else if (event) {
            setNote({ ok: true, text: "Saved." });
            router.refresh();
          } else router.push(`/admin/quiz?event=${r.id}`);
        } catch {
          setNote({ ok: false, text: "The connection failed. Please check whether it was saved before you try again." });
        }
        setBusy(false);
      }}
    >
      {event && <input type="hidden" name="id" value={event.id} />}
      {locked && <input type="hidden" name="kind" value={kind} />}
      <label className="text-sm font-semibold">
        Type of competition
        <select name={locked ? undefined : "kind"} required disabled={locked} value={kind} onChange={(e) => setKind(e.target.value)} className={`mt-1 ${field} text-base`}>
          <option value="" disabled>
            Choose the type
          </option>
          {KINDS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </select>
      </label>
      {k && (
        <div key={kind} className="flex flex-col gap-3">
          <label className="text-sm">
            Name of the competition
            <input name="name" required minLength={5} maxLength={120} defaultValue={event?.name ?? ""} placeholder={k.example} className={field} />
          </label>
          <label className="text-sm">
            Short code for registration numbers
            <input name="code" required readOnly={locked} maxLength={16} defaultValue={event?.code ?? ""} placeholder={k.code} className={`${field} uppercase placeholder:normal-case read-only:opacity-60`} />
          </label>
          {locked && <p className="text-xs text-foreground/60">The type and code cannot change now, because letters already carry them.</p>}
          <label className="text-sm">
            Date and time
            <input name="event_when" maxLength={80} defaultValue={event?.event_when ?? ""} placeholder="Saturday 20 March 2027, 9:00 am" className={field} />
          </label>
          <label className="text-sm">
            Venue
            <input name="venue" maxLength={120} defaultValue={event?.venue ?? ""} className={field} />
          </label>
          <label className="text-sm">
            Last day to register
            <input type="date" name="closes_on" defaultValue={event?.closes_on ?? ""} className={field} />
          </label>
          <label className="text-sm">
            Entry fee
            <input name="fee" maxLength={80} defaultValue={event ? event.fee : "Free"} className={field} />
          </label>
          <label className="text-sm">
            Towns allowed (one on each line). Leave empty to accept any town.
            <textarea name="towns" rows={5} defaultValue={event?.towns.join("\n") ?? ""} className={field} />
          </label>
          <label className="text-sm">
            Classes or age groups (one on each line)
            <textarea name="groups" rows={4} defaultValue={(start?.groups ?? k.groups).join("\n")} className={field} />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col justify-end text-sm">
              People in a team
              <input type="number" name="team_size" min={1} max={6} required defaultValue={start?.team_size ?? k.team} className={field} />
            </label>
            <label className="flex flex-col justify-end text-sm">
              Reserves
              <input type="number" name="reserves" min={0} max={2} required defaultValue={start?.reserves ?? k.reserves} className={field} />
            </label>
            <label className="flex flex-col justify-end text-sm">
              Places (if limited)
              <input type="number" name="places" min={1} max={500} defaultValue={event?.places ?? ""} className={field} />
            </label>
          </div>
          <label className="text-sm">
            Other information for {k.orgs.toLowerCase()} (subjects, rules, prizes)
            <textarea name="info" rows={4} maxLength={800} defaultValue={event?.info ?? ""} className={field} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="photo_medal" value="yes" defaultChecked={event?.photo_medal ?? false} className="h-5 w-5" />
            Winners get a photo medal (adds it to the consent)
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="is_open" value="yes" defaultChecked={event?.is_open ?? false} className="h-5 w-5" />
            Registration is open
          </label>
          {note && (
            <p role="status" className={`rounded-lg p-3 text-sm font-semibold ${note.ok ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-800"}`}>
              {note.text}
            </p>
          )}
          <div>
            <button disabled={busy} className="rounded-full bg-[#0d2a5c] px-6 py-3 text-sm font-bold text-white disabled:opacity-60">
              {busy ? "Saving…" : event ? "Save changes" : "Add competition"}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

/** The registration QR code, with a picture to download for letters. */
export function QrBox({ url, file }: { url: string; file: string }) {
  const m = qrMatrix(url);
  const size = m.length + 8;
  const path = m.flatMap((r, y) => r.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  const download = () => {
    const px = 16;
    const c = document.createElement("canvas");
    c.width = c.height = size * px;
    const g = c.getContext("2d");
    if (!g) return;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#000";
    m.forEach((r, y) => r.forEach((on, x) => on && g.fillRect((x + 4) * px, (y + 4) * px, px, px)));
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `${file} QR code.png`;
    a.click();
  };
  return (
    <div className="mt-3 flex items-center gap-4">
      <svg viewBox={`0 0 ${size} ${size}`} width="120" height="120" shapeRendering="crispEdges" role="img" aria-label="Registration QR code">
        <rect width="100%" height="100%" fill="#fff" />
        <path d={path} fill="#000" />
      </svg>
      <button type="button" onClick={download} className="rounded-full border border-black/20 px-4 py-2 text-sm font-semibold dark:border-white/20">
        Download QR code
      </button>
    </div>
  );
}
