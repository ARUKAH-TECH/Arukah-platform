// Competitions: the types of event the owner can choose, and the words each one uses.

export const QUIZ_PHONE = "059 534 8667";
export const QUIZ_WHATSAPP = "233595348667";

export type Kind = {
  id: string;
  title: string;
  org: string;
  orgs: string;
  head: string;
  teacher: string;
  person: string;
  people: string;
  groups: string[];
  team: number;
  reserves: number;
  example: string;
  code: string;
};

const SCHOOL = { org: "School", orgs: "Schools", head: "Headteacher", teacher: "Accompanying teacher", person: "Learner", people: "learners" };
const CHURCH = { org: "Church", orgs: "Churches", head: "Pastor", teacher: "Youth or Sunday school leader", person: "Member", people: "members" };
const JHS = ["JHS 1", "JHS 2", "JHS 3"];
const BASIC = ["Primary 4", "Primary 5", "Primary 6", ...JHS];
const AGES = ["9 to 12 years", "13 to 17 years", "18 years and above"];

export const KINDS: Kind[] = [
  { id: "schools-quiz", title: "Schools quiz and skills challenge", ...SCHOOL, groups: JHS, team: 3, reserves: 1, example: "ZEC Inter-Schools Quiz and Skills Challenge 2028", code: "ZEC-2028" },
  { id: "bible-quiz", title: "Church Bible quiz", ...CHURCH, groups: AGES, team: 3, reserves: 1, example: "R.O.M Inter-Church Bible Quiz 2027", code: "BIBLE-2027" },
  { id: "art-design", title: "Art and design competition", ...SCHOOL, groups: BASIC, team: 2, reserves: 0, example: "ZIVARUKAH Schools Art and Design Competition 2027", code: "ART-2027" },
  { id: "computing", title: "Computing and ICT competition", ...SCHOOL, groups: JHS, team: 2, reserves: 1, example: "ARUKAH TECH Schools Computing Competition 2027", code: "ICT-2027" },
  { id: "spelling-reading", title: "Spelling and reading competition", ...SCHOOL, groups: BASIC, team: 2, reserves: 1, example: "ZIVA Spelling and Reading Competition 2027", code: "SPELL-2027" },
  { id: "debate", title: "Debate or public speaking", ...SCHOOL, groups: JHS, team: 3, reserves: 1, example: "ZIVARUKAH Schools Debate 2027", code: "DEBATE-2027" },
  { id: "church-other", title: "Other church competition", ...CHURCH, groups: AGES, team: 4, reserves: 1, example: "Inter-Church Choir Competition 2027", code: "CHURCH-2027" },
  { id: "other", title: "Other competition (any group)", org: "Group", orgs: "Groups", head: "Leader", teacher: "Contact person", person: "Participant", people: "participants", groups: AGES, team: 3, reserves: 1, example: "ZIVARUKAH Community Competition 2027", code: "ZIV-2027" },
];

export const kindOf = (id: string): Kind => KINDS.find((k) => k.id === id) ?? KINDS[KINDS.length - 1];

/** "Learner 1, Learner 2, Reserve" and so on, for one event. */
export function rolesOf(e: { kind: string; team_size: number; reserves: number }): string[] {
  const k = kindOf(e.kind);
  const team = Array.from({ length: e.team_size }, (_, i) => (e.team_size === 1 ? k.person : `${k.person} ${i + 1}`));
  const extra = Array.from({ length: e.reserves }, (_, i) => (e.reserves === 1 ? "Reserve" : `Reserve ${i + 1}`));
  return [...team, ...extra];
}

/** The consent the head, pastor or leader confirms. Used on the form and on the printed letter. */
export function consentText(e: { kind: string; photo_medal: boolean }): string {
  const k = kindOf(e.kind);
  const who = k.org === "School" ? "each learner's parent or guardian" : `the parent or guardian of every ${k.person.toLowerCase()} under 18`;
  return `written consent from ${who}, including for event photos and videos${e.photo_medal ? ", and for a photo medal if our team wins" : ""}.`;
}

export const quizNumber = (code: string, no: number) => `${code}-${String(no).padStart(3, "0")}`;

export const quizDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
