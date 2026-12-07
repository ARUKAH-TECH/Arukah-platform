import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { AutoRefresh } from "@/features/zec/AutoRefresh";
import { fieldClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC live monitoring" };
export const dynamic = "force-dynamic";

const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour12: true, hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Africa/Accra" }) : "—");
const mins = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

type Attempt = {
  id: string;
  status: string;
  started_at: string | null;
  last_beat_at: string | null;
  used_ms: number;
  paused_ms: number;
  offline: boolean;
  submitted_at: string | null;
  submit_kind: string | null;
  exits: number;
  screenshots: number;
  returns: number;
  disconnects: number;
  zec_learners: { ziva_id: string; zec_classes: { name: string } } | null;
  zec_attempt_events: { kind: string; at: string }[];
};

// Read-only: shows what happened, for the admin to review. It does not prove
// cheating, and there is no way to add time here.
export default async function ZecMonitor({ searchParams }: PageProps<"/admin/zec/monitor">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const s = db();
  const { data: exams } = await s
    .from("zec_exams")
    .select("id, title, duration_min, opens_at, closes_at, status, zec_classes(name)")
    .in("status", ["published", "closed"])
    .order("opens_at", { ascending: false })
    .limit(50);
  const list = (exams ?? []) as unknown as { id: string; title: string; duration_min: number; opens_at: string; closes_at: string; status: string; zec_classes: { name: string } }[];
  const examId = String(sp.exam ?? list.find((e) => Date.parse(e.opens_at) <= Date.now() && e.status === "published")?.id ?? list[0]?.id ?? "");
  const exam = list.find((e) => e.id === examId);
  const { data } = exam
    ? await s
        .from("zec_attempts")
        .select("id, status, started_at, last_beat_at, used_ms, paused_ms, offline, submitted_at, submit_kind, exits, returns, screenshots, disconnects, zec_learners(ziva_id, zec_classes(name)), zec_attempt_events(kind, at)")
        .eq("exam_id", examId)
        .order("started_at", { ascending: true })
    : { data: [] };
  const rows = (data ?? []) as unknown as Attempt[];
  const dur = (exam?.duration_min ?? 0) * 60000;
  const now = Date.now();
  const running = rows.filter((r) => r.status === "in_progress").length;

  return (
    <AdminShell email={admin.email}>
      <AutoRefresh seconds={15} />
      <h1 className="text-2xl font-semibold tracking-tight">📡 Live examination monitoring</h1>
      <ZecNav active="monitor" />
      <form className="mt-4 flex items-end gap-2">
        <select name="exam" defaultValue={examId} className={`${fieldClasses} mt-0`}>
          {list.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title} · {e.zec_classes.name} · {e.status}
            </option>
          ))}
        </select>
        <button className={secondaryButtonClasses}>Show</button>
      </form>
      {exam && (
        <p className="mt-3 text-sm text-foreground/70">
          {exam.zec_classes.name} · opens {when(exam.opens_at)} · closes {when(exam.closes_at)} · {exam.duration_min} min · <strong>{running} writing now</strong> · updates every 15
          seconds
        </p>
      )}
      <p className="mt-2 text-xs text-foreground/60">
        Page exits, screenshot keys and disconnections are evidence for your review, not proof of cheating: a phone call, a low battery or a weak network can also cause them. Time cannot be
        added from here.
      </p>
      <ul className="mt-4 flex flex-col gap-3">
        {rows.map((r) => {
          const live = r.status === "in_progress";
          const gap = r.last_beat_at ? now - Date.parse(r.last_beat_at) : 0;
          const connected = live && !r.offline && gap < 35000;
          const left = Math.max(0, dur - r.used_ms - (connected ? gap : 0));
          return (
            <li key={r.id} className={box}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono font-bold">
                  {r.zec_learners?.ziva_id} <span className="font-sans text-sm font-normal text-foreground/60">{r.zec_learners?.zec_classes.name}</span>
                </p>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    r.status === "absent" ? "bg-red-100 text-red-800" : !live ? "bg-green-100 text-green-900" : connected ? "bg-blue-100 text-blue-900" : "bg-amber-100 text-amber-900"
                  }`}
                >
                  {r.status === "absent" ? "Absent" : !live ? `Submitted (${r.submit_kind === "auto" ? "time up" : "by learner"})` : connected ? "Writing · online" : "Writing · disconnected"}
                </span>
              </div>
              {r.status !== "absent" && (
                <p className="mt-1 text-sm">
                  Started {time(r.started_at)} · {live ? `time left ${mins(left)}` : `submitted ${time(r.submitted_at)}`} · paused {mins(r.paused_ms)} of 10:00 · left page{" "}
                  {r.exits}× · came back {r.returns}× · disconnections {r.disconnects}
                  {r.screenshots > 0 && <strong className="text-red-700"> · screenshot keys {r.screenshots}×</strong>}
                </p>
              )}
              {r.zec_attempt_events.length > 1 && (
                <details className="mt-1 text-xs">
                  <summary className="cursor-pointer">Event record ({r.zec_attempt_events.length})</summary>
                  <ul className="mt-1 grid grid-cols-2 gap-x-4 sm:grid-cols-3">
                    {[...r.zec_attempt_events]
                      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
                      .map((e, i) => (
                        <li key={i}>
                          {time(e.at)} · {e.kind.replace("_", " ")}
                        </li>
                      ))}
                  </ul>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      {exam && rows.length === 0 && <p className="mt-4 text-sm text-foreground/60">No learner has started this examination yet.</p>}
    </AdminShell>
  );
}
