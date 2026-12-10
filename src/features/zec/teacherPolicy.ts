// ZEC Subject Teachers' Participation and Examination Development Policy.
// Shown in full before a teacher applies. Change the VERSION whenever the text
// changes in a way that matters, so new acceptances are recorded against it.

export const TEACHER_POLICY_KEY = "teacher_participation";
export const TEACHER_POLICY_VERSION = "1.0 (10 Dec 2026)";
export const TEACHER_POLICY_TITLE = "ZEC Subject Teachers' Participation and Examination Development Policy";

export const TEACHER_POLICY: { heading: string; points: string[] }[] = [
  {
    heading: "1. About ZEC",
    points: [
      "ZIVA EXAMINATION CONSULT (ZEC) provides online examination practice and examination preparation for learners.",
      "ZEC is not an official examination body. It is not approved or accredited by GES, NaCCA or WAEC. When ZEC approves an examination, it means only that the examination passed ZEC's own quality checks.",
    ],
  },
  {
    heading: "2. Participation is free",
    points: [
      "Teachers pay nothing to take part: no registration fee, no application fee, no monthly subscription and no submission fee.",
      "Teachers are never required to buy any ZEC service.",
    ],
  },
  {
    heading: "3. Applying and appointment",
    points: [
      "You apply for one subject. Mathematics and Integrated Science teachers may apply for both.",
      "Accepting this policy does not mean you are appointed. The ZEC Director reviews every application and decides whether to approve it, reject it or ask for more information.",
      "Only the Director, or an administrator the Director authorises, can activate a teacher account, assign subjects and assign roles.",
      "Several teachers may support the same subject.",
    ],
  },
  {
    heading: "4. Roles",
    points: [
      "Subject Teacher: prepares examination questions and complete marking schemes, submits examinations, and corrects them when they are returned.",
      "Subject Reviewer: checks submissions for curriculum fit, accuracy, clarity, mark allocation and marking-scheme quality, scores them with the ZEC rubric and recommends approval, correction or rejection.",
      "Senior Subject Reviewer: coordinates the reviewers of a subject and sends a combined recommendation to the Director.",
      "Reviewers recommend; they do not give final approval. The Director makes the final decision and only the Director (or an authorised administrator) publishes an examination.",
    ],
  },
  {
    heading: "5. What every submission must include",
    points: [
      "The complete question paper, a complete marking scheme, the marks for each question, the class, the subject, the topics covered, the duration, and any diagrams or attachments needed.",
      "A marking scheme is compulsory. A submission without one is rejected automatically and is not reviewed until the marking scheme is added.",
      "Similar or repeated questions from different teachers may be flagged for a reviewer to compare. A flag is not an accusation; a person decides.",
    ],
  },
  {
    heading: "6. Your own work and its use",
    points: [
      "You confirm that what you submit is your own work, or that you have the right to submit it, and that it does not copy protected material without permission.",
      "Submitted papers, questions and marking schemes may be kept in the ZEC question bank and used for ZEC examinations and learner practice. Your contribution is recorded against your teacher ID.",
    ],
  },
  {
    heading: "7. Confidentiality and conduct",
    points: [
      "Keep unpublished examinations, marking schemes and review comments confidential. Do not share them with learners or anyone outside ZEC.",
      "You will not see learners' private details. Do not try to identify or contact learners through ZEC.",
      "Be honest, respectful and cooperative with reviewers and the Director. The Director may deactivate an account that breaks this policy.",
    ],
  },
  {
    heading: "8. Teacher appreciation",
    points: [
      "ZEC intends to provide monthly teacher appreciation payments from June 2027, subject to available programme funds. Appreciation amounts may vary. Unless a separate written agreement specifies a fixed amount, no teacher is guaranteed a fixed monthly payment.",
      "Quality matters more than the number of questions. Accurate questions, complete marking schemes, timely corrections and review work are all considered.",
      "You can see your own contribution and appreciation records. You cannot see other teachers' payment information.",
    ],
  },
  {
    heading: "9. Your details",
    points: [
      "ZEC keeps your name, school, email address, qualification, experience, classes and subjects to manage your account and to contact you by email.",
      "They are not shown to learners or to other teachers.",
    ],
  },
  {
    heading: "10. Changes to this policy",
    points: ["If this policy changes in an important way, ZEC will tell you by email and may ask you to accept the new version."],
  },
];

export const ROLE_LABEL: Record<string, string> = {
  subject_teacher: "Subject Teacher",
  subject_reviewer: "Subject Reviewer",
  senior_reviewer: "Senior Subject Reviewer",
};

/** "  kofi  MENSAH " → "kofi mensah", to compare a typed signature with the full name. */
export const sameName = (a: string, b: string) => {
  const n = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return n(a).length >= 3 && n(a) === n(b);
};
