// Shown while a ZEC page is loading: the ZIVA logo on a light background (not a blue screen).
export default function ZecLoading() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4" role="status" aria-label="Loading">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/zec-icons/watermark.webp" alt="" width={180} height={184} className="h-44 w-auto animate-pulse opacity-90" />
      <p className="text-sm font-semibold text-[#0b3d91] dark:text-white">Loading…</p>
    </div>
  );
}
