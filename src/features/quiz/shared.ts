export const QUIZ_NAME = "ZEC Inter-Schools Quiz and Skills Challenge 2027";
export const QUIZ_PHONE = "059 534 8667";
export const QUIZ_WHATSAPP = "233595348667";
export const QUIZ_ROLES = ["Learner 1", "Learner 2", "Learner 3", "Reserve"] as const;

export const quizNumber = (seq: number) => `ZEC-2027-${String(seq).padStart(3, "0")}`;

export const quizDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
