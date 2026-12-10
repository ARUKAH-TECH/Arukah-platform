import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ActionForm } from "@/features/zec/ActionForm";
import { MediaUploader } from "@/features/zec/MediaForms";
import { reviewMedia } from "@/features/zec/mediaActions";
import { fieldClasses, primaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC media library" };
export const dynamic = "force-dynamic";

type M = { id: string; storage_path: string; title: string; source: string; owner: string; permission: string; ai_generated: boolean; status: string; checked_note: string; created_at: string; zec_subjects: { name: string } | null };

export default async function MediaLibrary({ searchParams }: PageProps<"/admin/zec/media">) {
  const admin = await requireAdmin();
  const show = String((await searchParams).show ?? "pending");
  const s = db();
  const [{ data: subjects }, { data: rows }, { data: uses }] = await Promise.all([
    s.from("zec_subjects").select("id, name").eq("status", "active").order("name"),
    s
      .from("zec_media")
      .select("id, storage_path, title, source, owner, permission, ai_generated, status, checked_note, created_at, zec_subjects(name)")
      .eq("status", ["pending", "approved", "rejected"].includes(show) ? show : "pending")
      .order("created_at", { ascending: false })
      .limit(100),
    s.from("zec_question_media").select("media_id"),
  ]);
  const media = (rows ?? []) as unknown as M[];
  const used = new Map<string, number>();
  for (const u of uses ?? []) used.set(u.media_id, (used.get(u.media_id) ?? 0) + 1);
  const urls = new Map<string, string>();
  for (const m of media) {
    const u = (await s.storage.from("zec-files").createSignedUrl(m.storage_path, 3600)).data?.signedUrl;
    if (u) urls.set(m.id, u);
  }
  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">🖼️ Media library</h1>
      <ZecNav active="media" />
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Add a picture</h2>
        <p className="mt-1 text-sm text-foreground/70">Diagrams, graphs, tables, apparatus, tools and drawings. Record where each picture comes from and who owns it.</p>
        <div className="mt-3">
          <MediaUploader subjects={subjects ?? []} />
        </div>
      </section>
      <nav className="mt-6 flex gap-2 text-sm">
        {["pending", "approved", "rejected"].map((k) => (
          <a key={k} href={`?show=${k}`} className={`rounded-full px-3 py-1.5 font-semibold ${k === show ? "bg-[#0b3d91] text-white" : "border border-black/15 dark:border-white/15"}`}>
            {k === "pending" ? "Waiting for checking" : k === "approved" ? "Approved" : "Rejected"}
          </a>
        ))}
      </nav>
      <ul className="mt-4 flex flex-col gap-4">
        {!media.length && <li className="text-sm text-foreground/60">None.</li>}
        {media.map((m) => (
          <li key={m.id} className={`${box} text-sm`}>
            <div className="flex flex-wrap gap-4">
              {urls.get(m.id) && (
                <a href={urls.get(m.id)} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urls.get(m.id)} alt={m.title} className="h-40 w-56 rounded border bg-white object-contain" />
                </a>
              )}
              <ActionForm action={reviewMedia} submit="Save" className="flex min-w-64 flex-1 flex-col gap-1" buttonClass={`${primaryButtonClasses} self-start`}>
                <input type="hidden" name="id" value={m.id} />
                <p className="text-xs text-foreground/60">
                  {m.zec_subjects?.name ?? "Any subject"} · added {when(m.created_at)} · used in {used.get(m.id) ?? 0} question(s)
                </p>
                <input name="title" defaultValue={m.title} placeholder="Title" className={`${fieldClasses} mt-0`} />
                <input name="source" defaultValue={m.source} placeholder="Source" className={`${fieldClasses} mt-0`} />
                <input name="owner" defaultValue={m.owner} placeholder="Owner" className={`${fieldClasses} mt-0`} />
                <input name="permission" defaultValue={m.permission} placeholder="Permission" className={`${fieldClasses} mt-0`} />
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="ai" defaultChecked={m.ai_generated} /> Made with AI
                </label>
                <input name="checked_note" defaultValue={m.checked_note} placeholder="What you checked (required for AI pictures)" className={`${fieldClasses} mt-0`} />
                <select name="status" defaultValue={m.status === "pending" ? "approved" : m.status} className={`${fieldClasses} mt-0 max-w-xs`}>
                  <option value="approved">Approve (learners may see it)</option>
                  <option value="rejected">Reject</option>
                  <option value="pending">Keep waiting</option>
                </select>
              </ActionForm>
            </div>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
