import { createClient } from "@/lib/supabase/server";
import { currentLearner, db } from "@/server/zec/core";
import { certificatePdf } from "@/server/zec/certificates";

/** True for a signed-in admin who passed two-factor (same checks as requireAdmin, without redirecting). */
async function isAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") return false;
  const { data } = await supabase.from("admin_users").select("role").eq("user_id", user.id).maybeSingle();
  return Boolean(data);
}

// A certificate PDF: for the learner it belongs to, or the Director.
export async function GET(req: Request) {
  const no = new URL(req.url).searchParams.get("no") ?? "";
  if (!/^ZEC-C-\d{2}Q[1-4]-[A-Z0-9]{6}$/.test(no)) return new Response("Not found", { status: 404 });
  const { data: c } = await db().from("zec_certificates").select("cert_no, learner_id, name_on_cert, ziva_id, school, class_name, period, level, issued_at, stats, status").eq("cert_no", no).maybeSingle();
  if (!c || c.status !== "issued") return new Response("Not found", { status: 404 });
  const me = await currentLearner();
  if (me?.id !== c.learner_id && !(await isAdmin())) return new Response("Not allowed", { status: 403 });
  const pdf = await certificatePdf(c);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${no}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
