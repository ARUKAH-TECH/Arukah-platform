import "server-only";
import { randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServiceClient } from "@/lib/supabase/service";

// ZIVA EXAMINATION CONSULT (ZEC): learner accounts, separate from the
// website's own login. Passwords and recovery codes are stored only as
// scrypt hashes; session tokens only as SHA-256 hashes. Every zec_ table is
// closed to the browser and reached only through these server functions.

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;
const N = 16384, R = 8, P = 1, LEN = 32;

export function db() {
  return createServiceClient();
}

export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(secret, salt, LEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifySecret(secret: string, stored: string | null | undefined): Promise<boolean> {
  const parts = (stored ?? "").split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    // Still spend the same time so a missing account isn't faster to detect.
    await hashSecret(secret);
    return false;
  }
  const [, n, r, p, salt, key] = parts;
  const want = Buffer.from(key, "base64");
  const got = await scrypt(secret, Buffer.from(salt, "base64"), want.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
  return got.length === want.length && timingSafeEqual(got, want);
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
export function randomCode(len: number): string {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET.charAt(randomInt(ALPHABET.length));
  return s;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** "zec/26/1", "ZEC-26-PS-0001", "26/ps/1" → "ZEC/26/0001" or "ZEC/26/PS/0001", or null. */
export function normaliseZivaId(input: string): string | null {
  const m = input.trim().toUpperCase().match(/^(?:ZEC)?[\s/-]*(\d{2})[\s/-]+(?:(PS)[\s/-]+)?(\d{1,6})$/);
  if (!m) return null;
  // "1", "001", "0001" and "00001" all mean 0001.
  return `ZEC/${m[1]}/${m[2] ? "PS/" : ""}${String(Number(m[3])).padStart(4, "0")}`;
}

export function normaliseApplicationNo(input: string): string | null {
  const s = input.trim().toUpperCase().replace(/\s+/g, "");
  const m = s.match(/^(?:ZEC)?-?([A-Z0-9]{6})$/);
  return m ? `ZEC-${m[1]}` : null;
}

export const passwordProblem = (pw: string) =>
  pw.length < 4 ? "Use at least 4 characters for the password." : pw.length > 100 ? "That password is too long." : null;

// ---------- rate limits (stored in the database, so they hold across servers)

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
}

/** True when this key (and this device's network address) failed too often recently. */
export async function tooManyAttempts(key: string, max = 8, minutes = 15): Promise<boolean> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const ip = await clientIp();
  const { count } = await db()
    .from("zec_login_attempts")
    .select("id", { count: "exact", head: true })
    .in("key", [key, `ip:${ip}`])
    .eq("ok", false)
    .gte("at", since);
  return (count ?? 0) >= max;
}

export async function recordAttempt(key: string, ok: boolean) {
  const ip = await clientIp();
  await db().from("zec_login_attempts").insert([{ key, ok }, { key: `ip:${ip}`, ok }]);
}

// Automatic sign-in (owner, 12 Dec 2026): the page tries the password quietly while it is typed.
// Those quiet tries have their own, separate limit, so half-typed passwords never lock a learner out of
// the normal Sign in button, but nobody can guess passwords endlessly either.
export async function autoTooMany(key: string, max = 40, minutes = 15): Promise<boolean> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const ip = await clientIp();
  const { count } = await db()
    .from("zec_login_attempts")
    .select("id", { count: "exact", head: true })
    .in("key", [`auto:${key}`, `autoip:${ip}`])
    .eq("ok", false)
    .gte("at", since);
  return (count ?? 0) >= max;
}

export async function recordAutoMiss(key: string) {
  const ip = await clientIp();
  await db().from("zec_login_attempts").insert([{ key: `auto:${key}`, ok: false }, { key: `autoip:${ip}`, ok: false }]);
}

export async function logActivity(learnerId: string | null, actor: "admin" | "learner" | "system", action: string, detail: Record<string, unknown> = {}) {
  const { error } = await db().from("zec_activity").insert({ learner_id: learnerId, actor, action, detail });
  if (error) console.error("[zec] activity log failed", error.message);
}

// ---------- sessions

const COOKIE = "zec_session";
const HOURS = 12;

export async function startSession(learnerId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + HOURS * 3600_000);
  const { error } = await db().from("zec_sessions").insert({ token_hash: sha256(token), learner_id: learnerId, expires_at: expires.toISOString() });
  if (error) throw new Error("Could not start the session.");
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db().from("zec_sessions").delete().eq("token_hash", sha256(token));
  jar.delete(COOKIE);
}

export async function endAllSessions(learnerId: string) {
  await db().from("zec_sessions").delete().eq("learner_id", learnerId);
}

export type ZecLearner = {
  id: string;
  ziva_id: string;
  /** Private: shown only to the learner and the Director, never in results or to teachers. */
  full_name: string;
  school: string;
  status: "approved" | "suspended" | "inactive";
  class_id: string;
  class_name: string;
  academic_year: string;
  created_at: string;
};

/** The signed-in learner, or null. Suspended learners are signed out. */
export const currentLearner = cache(async (): Promise<ZecLearner | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { data } = await db()
    .from("zec_sessions")
    .select("expires_at, zec_learners(id, ziva_id, full_name, school, status, class_id, created_at, zec_classes(name), zec_academic_years(label))")
    .eq("token_hash", sha256(token))
    .maybeSingle();
  const row = data as unknown as {
    expires_at: string;
    zec_learners: { id: string; ziva_id: string; full_name: string; school: string; status: string; class_id: string; created_at: string; zec_classes: { name: string }; zec_academic_years: { label: string } } | null;
  } | null;
  if (!row?.zec_learners || new Date(row.expires_at).getTime() < Date.now()) return null;
  const l = row.zec_learners;
  if (l.status !== "approved" && l.status !== "inactive") return null;
  return { id: l.id, ziva_id: l.ziva_id, full_name: l.full_name ?? "", school: l.school, status: l.status, class_id: l.class_id, class_name: l.zec_classes.name, academic_year: l.zec_academic_years.label, created_at: l.created_at };
});

export async function requireLearner(): Promise<ZecLearner> {
  const learner = await currentLearner();
  if (!learner) redirect("/zec?signin=1");
  // Owner, 12 Dec 2026: no portal without a name. A learner without one must add it first.
  if (!learner.full_name?.trim()) redirect("/zec/name");
  return learner;
}

export async function notify(learnerId: string, title: string, body = "", link = "") {
  const { error } = await db().from("zec_notifications").insert({ learner_id: learnerId, title, body, link });
  if (error) console.error("[zec] notify failed", error.message);
}

/** Examinations are open to every learner (B7–B9), so their announcements go to everyone; classId is kept for callers. */
export async function notifyClass(_classId: string, title: string, body = "", link = "") {
  const { data } = await db().from("zec_learners").select("id").in("status", ["approved", "inactive"]);
  if (!data?.length) return;
  const { error } = await db().from("zec_notifications").insert(data.map((l) => ({ learner_id: l.id, title, body, link })));
  if (error) console.error("[zec] notify class failed", error.message);
}
