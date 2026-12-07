import type { Metadata } from "next";
import Link from "next/link";
import { RecoverForm } from "@/features/zec/forms";
import { Card } from "../Card";

export const metadata: Metadata = { title: "Forgot password" };

export default function RecoverPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Forgot your password?</h1>
      <Card>
        <p className="mb-4 text-sm leading-6 text-foreground/75">Use the personal recovery code you were given when you were approved.</p>
        <RecoverForm />
      </Card>
      <p className="text-sm leading-6 text-foreground/70">
        Lost your recovery code too?{" "}
        <Link href="/zec/help" className="font-semibold underline">
          Ask ZIVA for help
        </Link>
        . The administrator checks that the account is yours before allowing a new password. Nobody can see your old password.
      </p>
      <p className="text-center text-sm">
        <Link href="/zec" className="underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
