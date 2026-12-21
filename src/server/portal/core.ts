import "server-only";
import { randomBytes, randomInt, createHash } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServiceClient } from "@/lib/supabase/service";
import { hashSecret, verifySecret } from "@/server/zec/core";

// ZIVA Special Classes Students Portal (home service), 21 Dec 2026.
// Separate from the website's admin login and from ZEC. Students sign in with
// their name + 4 digits, parents with their phone + 4 digits. Codes are kept
// only as scrypt hashes and sessions only as SHA-256 hashes. Every sp_ table
// is closed to the browser; only these server functions reach them.

export { hashSecret, verifySecret };

export function db() {
  return createServiceClient();
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** "  kofi   ASANTE " → "kofi asante": how names are matched at sign-in. */
export function nameKey(name: string) {
  return name.normalize("NFKC").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

/** "024 000 0000", "+233 24 000 0000", "233240000000" → "0240000000", or null. */
export function normalisePhone(input: string): string | null {
  const d = input.replace(/\D+/g, "");
  if (/^0\d{9}$/.test(d)) return d;
  if (/^233\d{9}$/.test(d)) return `0${d.slice(3)}`;
  if (/^\d{9}$/.test(d)) return `0${d}`;
  return null;
}

/** "0240000000" → "233240000000" for WhatsApp links. */
export function phoneToWhatsApp(phone: string) {
  return `233${phone.slice(1)}`;
}

export function newPin() {
  return String(randomInt(0, 10000)).padStart(4, "0");
}

// ---------- rate limit: 5 wrong tries lock that login (and the device's network) for 15 minutes

const MAX_TRIES = 5;
const LOCK_MINUTES = 15;

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
}

export async function isLocked(key: string): Promise<boolean> {
  const since = new Date(Date.now() - LOCK_MINUTES * 60_000).toISOString();
  const ip = await clientIp();
  const [{ count: byKey }, { count: byIp }] = await Promise.all([
    db().from("sp_login_attempts").select("id", { count: "exact", head: true }).eq("key", key).eq("ok", false).gte("at", since),
    db().from("sp_login_attempts").select("id", { count: "exact", head: true }).eq("key", `ip:${ip}`).eq("ok", false).gte("at", since),
  ]);
  // The network limit is looser, since a family or a school may share one.
  return (byKey ?? 0) >= MAX_TRIES || (byIp ?? 0) >= MAX_TRIES * 4;
}

export async function recordAttempt(key: string, ok: boolean) {
  const ip = await clientIp();
  await db().from("sp_login_attempts").insert([{ key, ok }, { key: `ip:${ip}`, ok }]);
}

/** Admin "unlock": forgets recent wrong tries for this login. */
export async function clearAttempts(key: string) {
  await db().from("sp_login_attempts").delete().eq("key", key);
}

// ---------- sessions

const COOKIE = "zsp_session";
const DAYS = 30;

export async function startSession(kind: "student" | "parent", personId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + DAYS * 86_400_000);
  const { error } = await db().from("sp_sessions").insert({ token_hash: sha256(token), kind, person_id: personId, expires_at: expires.toISOString() });
  if (error) throw new Error("Could not start the session.");
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db().from("sp_sessions").delete().eq("token_hash", sha256(token));
  jar.delete(COOKIE);
}

export async function endSessionsFor(personId: string) {
  await db().from("sp_sessions").delete().eq("person_id", personId);
}

export type PortalStudent = {
  id: string;
  student_no: string;
  full_name: string;
  class_level: string;
  school: string;
  subjects: string[];
  service: "home" | "online";
  status: "active" | "stopped";
  category: "basic" | "shs" | "university";
  programme: string;
  major: string;
  level: string;
  institution: string;
  reg_number: string;
};

export type PortalParent = { id: string; full_name: string; phone: string; status: "active" | "stopped" };

export type PortalPerson = { kind: "student"; student: PortalStudent } | { kind: "parent"; parent: PortalParent };

export const STUDENT_COLUMNS = "id, student_no, full_name, class_level, school, subjects, service, status, category, programme, major, level, institution, reg_number";

export const currentPerson = cache(async (): Promise<PortalPerson | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { data: s } = await db().from("sp_sessions").select("kind, person_id, expires_at").eq("token_hash", sha256(token)).maybeSingle();
  if (!s || new Date(s.expires_at).getTime() < Date.now()) return null;
  if (s.kind === "student") {
    const { data } = await db().from("sp_students").select(STUDENT_COLUMNS).eq("id", s.person_id).maybeSingle();
    if (!data || data.status !== "active") return null;
    return { kind: "student", student: data as PortalStudent };
  }
  const { data } = await db().from("sp_parents").select("id, full_name, phone, status").eq("id", s.person_id).maybeSingle();
  if (!data || data.status !== "active") return null;
  return { kind: "parent", parent: data as PortalParent };
});

export async function requirePerson(): Promise<PortalPerson> {
  const person = await currentPerson();
  if (!person) redirect("/students");
  return person;
}

/** The children a parent may see. */
export async function parentChildren(parentId: string): Promise<PortalStudent[]> {
  const { data } = await db().from("sp_parent_students").select(`relationship, sp_students(${STUDENT_COLUMNS})`).eq("parent_id", parentId);
  return ((data ?? []) as unknown as { sp_students: PortalStudent | null }[])
    .map((r) => r.sp_students)
    .filter((s): s is PortalStudent => Boolean(s && s.status === "active"))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
}

/**
 * The student whose records the signed-in person may see: the student
 * themself, or (for a parent) one of their own children. Anyone else → null.
 */
export async function viewableStudent(studentId?: string): Promise<{ person: PortalPerson; student: PortalStudent } | null> {
  const person = await currentPerson();
  if (!person) return null;
  if (person.kind === "student") {
    if (studentId && studentId !== person.student.id) return null;
    return { person, student: person.student };
  }
  if (!studentId) return null;
  const kids = await parentChildren(person.parent.id);
  const student = kids.find((k) => k.id === studentId);
  return student ? { person, student } : null;
}

// ---------- grades (Ghana basic school style, as on the report card)

export const GRADES = [
  { min: 80, grade: "A", level: "Advanced" },
  { min: 70, grade: "P", level: "Proficient" },
  { min: 60, grade: "AP", level: "Approaching Proficiency" },
  { min: 50, grade: "D", level: "Developing" },
  { min: 0, grade: "B", level: "Beginning" },
] as const;

export function gradeFor(total: number) {
  return GRADES.find((g) => total >= g.min) ?? GRADES[GRADES.length - 1];
}

export function cedis(n: number) {
  return `GH₵ ${n.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function niceDate(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" });
}

// ---------- learner groups and academic years

export const CATEGORIES = {
  basic: { label: "Primary / JHS", item: "Subject", items: "Subjects" },
  shs: { label: "SHS", item: "Subject", items: "Subjects" },
  university: { label: "University (online)", item: "Course", items: "Courses" },
} as const;

/** Ghana's school year starts in September: Dec 2026 → "2026/2027", Mar 2027 → "2026/2027". */
export function currentAcademicYear(d = new Date()) {
  const y = d.getFullYear();
  return d.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
}
