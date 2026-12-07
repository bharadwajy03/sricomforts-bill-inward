import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getSignedInUser } from "@/lib/auth/session";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Change password" };

/**
 * Outside the portal frame on purpose: a user who still has the default
 * password is sent here by getCurrentUser() and can do nothing else first.
 */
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
  const user = await getSignedInUser();
  const forced = user.mustChangePassword;

  return (
    <>
      <div className="space-y-1.5 text-center">
        <h1 className="text-lg font-semibold text-brand-navy">{forced ? "Choose your own password" : "Change password"}</h1>
        <p className="text-sm text-muted-foreground">
          {forced ? (
            <>
              Welcome, {user.fullName}. You signed in with the default password. Choose your own before you continue.
            </>
          ) : (
            <>Signed in as {user.username}. Your other PCs will be signed out.</>
          )}
        </p>
      </div>

      <ChangePasswordForm forced={forced} />

      <div className="flex justify-center gap-4 text-sm">
        {!forced && (
          <Link href="/" className="text-muted-foreground underline-offset-4 hover:underline">
            Back to the portal
          </Link>
        )}
        <form action="/logout" method="post">
          <button type="submit" className="text-muted-foreground underline-offset-4 hover:underline">
            Sign out
          </button>
        </form>
      </div>
    </>
  );
}
