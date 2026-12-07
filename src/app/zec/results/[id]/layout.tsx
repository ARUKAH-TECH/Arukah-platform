import type { ReactNode } from "react";
import { requireLearner } from "@/server/zec/core";
import { ScreenGuard } from "@/features/zec/ScreenGuard";

// Results and answer review after an examination: watermarked with the learner's
// ZEC ID, hidden when the page is not in front, no copying or printing.
export default async function ResultsLayout({ children }: { children: ReactNode }) {
  const me = await requireLearner();
  return <ScreenGuard label={me.ziva_id ?? "ZEC"}>{children}</ScreenGuard>;
}
