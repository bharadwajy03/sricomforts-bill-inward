"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login, type LoginState } from "./actions";

const NOTICES: Record<string, string> = {
  inactive: "This account has been deactivated. Please contact the admin.",
  signedout: "You have been signed out.",
};

export function LoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const notice = NOTICES[params.get("reason") ?? ""];
  const message = state.error ?? notice;

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={params.get("next") ?? ""} />

      <div className="space-y-1.5">
        <Label htmlFor="username">Username</Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          required
          defaultValue={state.username ?? ""}
          aria-invalid={state.error ? true : undefined}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={state.error ? true : undefined}
        />
      </div>

      {message && (
        <p
          role={state.error ? "alert" : "status"}
          className={state.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
        >
          {message}
        </p>
      )}

      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending && <LoaderCircle className="animate-spin" data-icon="inline-start" />}
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
