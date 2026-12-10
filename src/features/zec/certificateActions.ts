"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity, notify } from "@/server/zec/core";
import { candidates, newCertNo, periodTitle, LEVELS } from "@/server/zec/certificates";

export type CertState = { error?: string; ok?: string } | undefined;
const PERIOD = /^\d{4}-Q[1-4]$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** The Director issues certificates to the ticked learners who qualify. Levels are re-checked on the server. */
export async function issueCertificates(_: CertState, f: FormData): Promise<CertState> {
  await requireAdmin();
  const period = text(f, "period");
  if (!PERIOD.test(period)) return { error: "Unknown quarter." };
  const picked = new Set(f.getAll("learner").map(String));
  if (!picked.size) return { error: "Tick the learners to receive certificates." };
  const list = (await candidates(period)).filter((c) => picked.has(c.learnerId));
  const s = db();
  let issued = 0;
  const skipped: string[] = [];
  for (const c of list) {
    if (!c.level) {
      skipped.push(`${c.zivaId} (does not qualify)`);
      continue;
    }
    if (c.issued) continue;
    if (c.name.trim().length < 3) {
      skipped.push(`${c.zivaId} (no name yet)`);
      continue;
    }
    for (let i = 0; i < 5; i++) {
      const { error } = await s.from("zec_certificates").insert({
        cert_no: newCertNo(period),
        learner_id: c.learnerId,
        period,
        level: c.level,
        name_on_cert: c.name.trim(),
        ziva_id: c.zivaId,
        school: c.school,
        class_name: c.className,
        stats: { examsSet: c.examsSet, examsWritten: c.examsWritten, examPct: c.examPct, weeks: c.weeks, totalWeeks: c.totalWeeks },
      });
      if (!error) {
        issued++;
        await notify(
          c.learnerId,
          `🏅 ${LEVELS[c.level].label} certificate for ${periodTitle(period)}`,
          "Well done for your consistent work! Download your certificate in My results.",
          "/zec/home?tab=results#certificates",
        );
        await logActivity(c.learnerId, "admin", "certificate issued", { period, level: c.level });
        break;
      }
      if (error.code !== "23505") {
        skipped.push(`${c.zivaId} (${error.message})`);
        break;
      }
    }
  }
  revalidatePath("/admin/zec/certificates");
  return { ok: `${issued} certificate(s) issued.${skipped.length ? ` Not issued: ${skipped.join(", ")}.` : ""}` };
}

/** Revokes a certificate issued by mistake. It then shows as not valid on the check page. */
export async function revokeCertificate(_: CertState, f: FormData): Promise<CertState> {
  await requireAdmin();
  const no = text(f, "cert_no");
  const reason = text(f, "reason").slice(0, 300);
  if (reason.length < 3) return { error: "Write the reason." };
  const { data } = await db().from("zec_certificates").update({ status: "revoked", revoked_reason: reason }).eq("cert_no", no).eq("status", "issued").select("learner_id").maybeSingle();
  if (!data) return { error: "Certificate not found." };
  await logActivity(data.learner_id, "admin", "certificate revoked", { cert_no: no, reason });
  revalidatePath("/admin/zec/certificates");
  return { ok: "Revoked." };
}
