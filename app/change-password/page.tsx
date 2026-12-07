import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Change password" };

/** Optional: any user can change their own password from the header. */
export default function ChangePasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6 rounded-xl border bg-card p-6 shadow-sm">
        <Image
          src="/brand/sricomforts-logo-transparent.png"
          alt="Sri Comforts"
          width={1506}
          height={283}
          priority
          className="mx-auto h-auto w-48"
        />
        <Suspense fallback={<Skeleton className="h-80 w-full" />}>
          <Content />
        </Suspense>
      </div>
    </main>
  );
}

async function Content() {
  const user = await getCurrentUser();

  return (
    <>
      <div className="space-y-1.5 text-center">
        <h1 className="text-lg font-semibold text-brand-navy">Change password</h1>
        <p className="text-sm text-muted-foreground">Signed in as {user.username}. Your other PCs will be signed out.</p>
      </div>

      <ChangePasswordForm />

      <div className="flex justify-center text-sm">
        <Link href="/" className="text-muted-foreground underline-offset-4 hover:underline">
          Back to the portal
        </Link>
      </div>
    </>
  );
}
