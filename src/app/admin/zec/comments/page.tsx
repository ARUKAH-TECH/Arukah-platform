import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ActionForm } from "@/features/zec/ActionForm";
import { markCommentsRead, replyComment } from "@/features/zec/commentActions";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC comments" };
export const dynamic = "force-dynamic";

type C = {
  id: string;
  body: string;
  reply: string;
  replied_at: string | null;
  read_at: string | null;
  created_at: string;
  zec_learners: { ziva_id: string | null; school: string } | null;
  zec_teachers: { full_name: string; school: string } | null;
};

export default async function ZecComments() {
  const admin = await requireAdmin();
  const { data } = await db()
    .from("zec_comments")
    .select("id, body, reply, replied_at, read_at, created_at, zec_learners(ziva_id, school), zec_teachers(full_name, school)")
    .order("created_at", { ascending: false })
    .limit(300);
  const rows = (data ?? []) as unknown as C[];
  const open = rows.filter((r) => !r.reply);
  const done = rows.filter((r) => r.reply);
  const item = (r: C) => (
    <li key={r.id} className={`rounded-xl border p-3 ${r.read_at ? "border-black/10 dark:border-white/10" : "border-[#0b3d91]"}`}>
      <p className="text-xs text-foreground/70">
        {r.zec_teachers ? `Teacher · ${r.zec_teachers.full_name}, ${r.zec_teachers.school}` : `Learner · ${r.zec_learners?.ziva_id ?? "(not yet approved)"}, ${r.zec_learners?.school ?? ""}`} · {when(r.created_at)}
      </p>
      <p className="mt-1 whitespace-pre-line">{r.body}</p>
      {r.reply && (
        <p className="mt-2 whitespace-pre-line rounded-lg bg-blue-50 p-2 text-sm text-blue-950">
          <strong>Your reply ({when(r.replied_at)}):</strong> {r.reply}
        </p>
      )}
      <ActionForm action={replyComment} submit={r.reply ? "Change reply" : "Reply"} className="mt-2 flex flex-col gap-1" buttonClass={`${r.reply ? secondaryButtonClasses : primaryButtonClasses} self-start`}>
        <input type="hidden" name="id" value={r.id} />
        <textarea name="reply" rows={2} required maxLength={1500} defaultValue={r.reply} className={fieldClasses} />
      </ActionForm>
    </li>
  );
  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">💬 Comments from learners and teachers</h1>
      <ZecNav active="comments" />
      <section className={`${box} mt-6`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Waiting for your reply ({open.length})</h2>
          {rows.some((r) => !r.read_at) && (
            <form action={markCommentsRead}>
              <button className={secondaryButtonClasses}>Mark all as read</button>
            </form>
          )}
        </div>
        {open.length ? <ul className="mt-3 flex flex-col gap-3">{open.map(item)}</ul> : <p className="mt-2 text-sm text-foreground/70">None.</p>}
      </section>
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Answered ({done.length})</h2>
        {done.length ? <ul className="mt-3 flex flex-col gap-3">{done.map(item)}</ul> : <p className="mt-2 text-sm text-foreground/70">None yet.</p>}
      </section>
    </AdminShell>
  );
}
