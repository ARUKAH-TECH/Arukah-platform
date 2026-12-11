// ZEC policies shown to learners, parents and teachers. Change a version when its text changes in a way that matters.
// The teachers' participation policy is in teacherPolicy.ts. The privacy notice is on hold until the owner finishes
// the data-protection course (owner's decision), so it is not published here yet.

export type Policy = { key: string; title: string; version: string; audience: string; sections: { heading: string; points: string[] }[] };

export const DISCLAIMER =
  "ZIVA EXAMINATION CONSULT (ZEC) is a private examination-practice service. It is not an official examination body and is not approved or accredited by GES, NaCCA or WAEC. \"ZEC approved\" means only that an examination passed ZEC's own quality checks.";

export const POLICIES: Policy[] = [
  {
    key: "quality",
    title: "ZEC Examination Quality Assurance Policy",
    version: "1.0 (10 Dec 2026)",
    audience: "Everyone",
    sections: [
      {
        heading: "1. Purpose",
        points: [
          "Every ZEC examination is checked before learners write it, so that questions are accurate, fair and suited to the class.",
          "ZEC approval is ZEC's own quality check. It is not GES, NaCCA or WAEC approval.",
        ],
      },
      {
        heading: "2. Who checks",
        points: [
          "Subject Teachers write the questions and a complete marking scheme. A paper without a marking scheme is rejected automatically.",
          "Subject Reviewers score each paper with the 100-mark rubric below and recommend approval, correction or rejection. Senior Subject Reviewers send a combined recommendation.",
          "The ZEC Director makes the final decision, records whether they agree with the reviewers and why, and is the only person who publishes an examination.",
        ],
      },
      {
        heading: "3. The 100-mark rubric (ZEC-EQAS)",
        points: [
          "Curriculum alignment (NaCCA/GES or stated curriculum) 20 · accuracy of questions and answers 15 · coverage of topics and strands 15 · cognitive level and thinking skills 15 · clarity 10 · mark allocation and time 10 · fairness and learner suitability 5 · diagrams and formatting 5 · marking-scheme quality 5.",
          "Bands: 90–100 Excellent · 80–89 Very Good · 70–79 Good · 60–69 Fair · below 60 Not Approved.",
        ],
      },
      {
        heading: "4. Critical defects",
        points: [
          "A paper cannot be approved, whatever its score, while it has a critical defect: an incorrect answer key, a serious curriculum mismatch, unresolved ambiguity, inconsistent marks, missing pages or diagrams, unsafe practical instructions, or a missing or inadequate marking scheme.",
          "The paper goes back to the teacher, is corrected and is reviewed again.",
        ],
      },
      {
        heading: "5. Repeated questions",
        points: [
          "The computer flags questions that look like ones already in the bank. A person decides whether each is an exact repeat, a similar question, the same concept or not related. A past-examination year is shown only when it is confirmed by records; ZEC never invents one.",
        ],
      },
      { heading: "6. Records", points: ["Submissions, reviews, corrections, decisions and publication are all recorded."] },
    ],
  },
  {
    key: "subscription",
    title: "ZEC Learner Subscription and Teacher Appreciation Policy",
    version: "1.0 (10 Dec 2026)",
    audience: "Learners and parents or guardians",
    sections: [
      {
        heading: "1. When fees start",
        points: [
          "ZEC is free until 31 May 2027. From 1 June 2027 the fee is GH₵20 per calendar month for each learner, unless the Director formally changes it.",
          "Learners already on ZEC who are writing BECE 2027 stay free until they finish BECE (the Director announces the date).",
        ],
      },
      {
        heading: "2. Calendar months",
        points: [
          "One payment covers one calendar month, from the 1st to the last day (for example 1–31 August). It is not 30 days from the day you pay.",
          "The fee is not reduced for joining part of the way through a month.",
        ],
      },
      {
        heading: "3. Five grace days",
        points: [
          "After a paid month ends, learners can still write examinations for 5 more days (for example 1–5 August).",
          "If the next month is not paid and confirmed by the end of the 5th day, new examinations cannot be started from the 6th day. An examination already started can be finished.",
          "Paying again restores access straight away. Nothing is deleted: the account, examination history and results are kept.",
        ],
      },
      {
        heading: "4. Paying",
        points: [
          "Pay on your ZEC dashboard with Mobile Money or card through Paystack, or as ZEC instructs. A month is counted only after the payment is confirmed.",
          "Keep the MoMo SMS as your receipt. Learners can never change their own payment status.",
          "If you paid by mistake or twice for the same month, contact ZEC on WhatsApp.",
        ],
      },
      {
        heading: "5. Where the money goes",
        points: [
          "Fees pay for hosting, payment charges, administration, savings and development, learner support and the teacher appreciation programme.",
          "ZEC intends to provide monthly teacher appreciation payments from June 2027, subject to available programme funds. Appreciation amounts may vary. Unless a separate written agreement specifies a fixed amount, no teacher is guaranteed a fixed monthly payment.",
          "Teachers pay nothing to take part in ZEC.",
        ],
      },
    ],
  },
  {
    key: "terms",
    title: "ZEC Learner Terms and Conditions",
    version: "1.0 (10 Dec 2026)",
    audience: "Learners and parents or guardians",
    sections: [
      {
        heading: "1. Your account",
        points: [
          "Each learner has one account and one ZEC ID. Do not share your password or let anyone else write examinations for you.",
          "A parent or guardian agrees to the learner taking part. ZEC asks only for the school, the class and consent; no email address is needed.",
        ],
      },
      {
        heading: "2. Honest work",
        points: [
          "Write examinations by yourself. Do not copy, share questions or answers, or use another person's help during an examination.",
          "ZEC may suspend an account for cheating or misuse.",
        ],
      },
      {
        heading: "3. ZEC's materials",
        points: [
          "Questions, papers and marking schemes belong to ZEC and its teachers. Do not copy, sell or post them.",
          "Results show how you did on ZEC's practice examinations. They are not official BECE or school results.",
        ],
      },
      { heading: "4. Fees", points: ["Fees follow the ZEC Learner Subscription and Teacher Appreciation Policy."] },
    ],
  },
  {
    key: "exam-rules",
    title: "ZEC Examination Participation Rules",
    version: "1.0 (10 Dec 2026)",
    audience: "Learners",
    sections: [
      {
        heading: "Before you start",
        points: [
          "Each examination opens and closes at set times. Start within the window; you then get the full time allowed.",
          "Most examinations allow one attempt only.",
        ],
      },
      {
        heading: "While you write",
        points: [
          "Questions come one at a time. The clock is kept by ZEC's server, so it keeps running if you leave the page.",
          "If your connection drops, ZEC pauses for up to 10 minutes while you reconnect.",
          "Answers and marking schemes are never shown during an examination.",
          "When time ends, your examination is submitted automatically. You may submit early after checking your answers.",
        ],
      },
      {
        heading: "Drawing and practical questions",
        points: ["Where a question asks you to draw, design or do practical work, do it on paper and show it to your subject teacher at school. ZEC does not mark drawings online."],
      },
      {
        heading: "Results",
        points: ["Results are released after marking and the Director's approval. Answers and marking schemes may be shown after release."],
      },
    ],
  },
];

export const policyByKey = (k: string) => POLICIES.find((p) => p.key === k) ?? null;
export const SUBSCRIPTION = POLICIES.find((p) => p.key === "subscription")!;

/** Policies shown to the public now: the subscription policy and fee terms appear only once fees are announced. */
export function visiblePolicies(announced: boolean): Policy[] {
  if (announced) return POLICIES;
  return POLICIES.filter((p) => p.key !== "subscription").map((p) =>
    p.key === "terms" ? { ...p, sections: p.sections.filter((x) => !x.heading.includes("Fees")) } : p,
  );
}
