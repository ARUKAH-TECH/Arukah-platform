export function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-black/10 bg-white/80 p-5 shadow-sm backdrop-blur-[1px] dark:border-white/10 dark:bg-zinc-900/80">
      {title && <h2 className="mb-4 text-lg font-bold tracking-tight">{title}</h2>}
      {children}
    </section>
  );
}
