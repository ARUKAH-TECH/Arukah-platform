import { db } from "@/server/zec/core";
import { CommentBox } from "@/features/zec/CommentBox";

const show = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" });

/** A learner's or teacher's own comments with ZIVA's replies, and the box to send a new one. */
export async function MyComments({ who, id }: { who: "learner" | "teacher"; id: string }) {
  const { data } = await db()
    .from("zec_comments")
    .select("id, body, reply, replied_at, created_at")
    .eq(who === "learner" ? "learner_id" : "teacher_id", id)
    .order("created_at", { ascending: false })
    .limit(20);
  return (
    <section id="comments" className="scroll-mt-4 rounded-2xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-zinc-900">
      <h2 className="mb-4 text-lg font-bold tracking-tight">Comments to ZIVA</h2>
      <CommentBox who={who} />
      {(data ?? []).length > 0 && (
        <ul className="mt-4 flex flex-col gap-3">
          {(data ?? []).map((c) => (
            <li key={c.id} className="rounded-xl bg-black/5 p-3 text-sm dark:bg-white/5">
              <p className="whitespace-pre-line">{c.body}</p>
              <p className="mt-1 text-xs text-foreground/60">{show(c.created_at)}</p>
              {c.reply ? (
                <p className="mt-2 whitespace-pre-line rounded-lg bg-blue-50 p-2 text-blue-950">
                  <strong>ZIVA:</strong> {c.reply}
                </p>
              ) : (
                <p className="mt-1 text-xs text-foreground/60">Waiting for a reply.</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
