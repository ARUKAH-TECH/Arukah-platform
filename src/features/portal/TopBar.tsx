import Link from "next/link";
import { signOut } from "@/features/portal/actions";

export function TopBar({ name, back }: { name: string; back?: { href: string; label: string } }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#d6e2f2] pb-3">
      {back ? (
        <Link href={back.href} className="text-sm font-semibold text-[#0b4f9c]">
          ← {back.label}
        </Link>
      ) : (
        <p className="text-sm text-[#475569]">
          Signed in as <span className="font-semibold text-[#0b4f9c]">{name}</span>
        </p>
      )}
      <form action={signOut}>
        <button className="rounded-full border border-[#0b4f9c] px-3 py-1.5 text-xs font-semibold text-[#0b4f9c]">Sign out</button>
      </form>
    </div>
  );
}
