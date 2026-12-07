import type { Metadata } from "next";
import { db, requireLearner } from "@/server/zec/core";
import { logout } from "@/features/zec/actions";
import { ChangePasswordForm } from "@/features/zec/forms";
import { Card } from "../Card";

export const metadata: Metadata = { title: "My dashboard" };
export const dynamic = "force-dynamic";

export default async function LearnerHome() {
  const me = await requireLearner();
  const { data: ref } = await db().from("zec_invite_codes").select("code").eq("owner_learner_id", me.id).eq("kind", "referral").is("revoked_at", null).maybeSingle();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-foreground/60">Welcome</p>
          <h1 className="font-mono text-2xl font-bold tracking-tight">{me.ziva_id}</h1>
        </div>
        <form action={logout}>
          <button type="submit" className="rounded-full border border-black/15 px-4 py-2 text-sm font-semibold dark:border-white/20">
            Sign out
          </button>
        </form>
      </div>

      {me.status === "inactive" && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          Your account is <strong>inactive</strong>. You can see your records, but you cannot start examinations until ZIVA reactivates your account.
        </p>
      )}

      <Card title="Examinations">
        <p className="text-sm text-foreground/70">No examinations yet. Available, upcoming and completed examinations will appear here.</p>
      </Card>

      <Card title="My account">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-foreground/60">ZIVA ID</dt>
          <dd className="font-mono font-semibold">{me.ziva_id}</dd>
          <dt className="text-foreground/60">School</dt>
          <dd>{me.school}</dd>
          <dt className="text-foreground/60">Class</dt>
          <dd>{me.class_name}</dd>
          <dt className="text-foreground/60">Registered</dt>
          <dd>{me.academic_year}</dd>
          <dt className="text-foreground/60">My invitation code</dt>
          <dd className="font-mono font-semibold">{ref?.code ?? "None"}</dd>
        </dl>
        <p className="mt-3 text-xs text-foreground/60">Share your invitation code with a friend who wants to join ZEC.</p>
      </Card>

      <Card title="Change password">
        <ChangePasswordForm />
      </Card>
    </div>
  );
}
