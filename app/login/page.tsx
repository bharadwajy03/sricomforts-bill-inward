import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6 rounded-xl border bg-card p-6 shadow-sm">
        <div className="space-y-3 text-center">
          <Image
            src="/brand/sricomforts-logo-transparent.png"
            alt="Sri Comforts"
            width={1506}
            height={283}
            priority
            className="mx-auto h-auto w-56"
          />
          <h1 className="text-base font-semibold text-brand-navy">Bill Inward Portal</h1>
        </div>

        <Suspense>
          <LoginForm />
        </Suspense>

        <p className="text-center text-xs text-muted-foreground">Forgot your password? Ask the admin.</p>
      </div>
    </main>
  );
}
