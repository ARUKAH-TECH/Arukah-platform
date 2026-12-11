/**
 * The ZEC logo as a faint watermark over every ZEC page (learners, teachers, reviewers and the Director).
 * It sits above the page content so it also shows through white cards, but it never blocks taps or text selection.
 */
export function ZecWatermark() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 bg-center bg-no-repeat opacity-[0.06] print:opacity-[0.12] dark:opacity-[0.05]"
      style={{ backgroundImage: "url(/zec-icons/watermark.webp)", backgroundSize: "min(80vw, 480px) auto" }}
    />
  );
}
