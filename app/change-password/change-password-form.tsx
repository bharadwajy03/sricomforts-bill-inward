"use client";

import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_PASSWORD } from "@/lib/masters/schemas";
import { changePassword, type ChangePasswordState } from "./actions";

const FIELDS = [
  { name: "current", autoComplete: "current-password" },
  { name: "password", autoComplete: "new-password", hint: "At least 10 characters, with letters and digits." },
  { name: "confirm", autoComplete: "new-password" },
] as const;

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const [state, action, pending] = useActionState<ChangePasswordState, FormData>(changePassword, {});
  const labels = {
    current: forced ? `Current password (${DEFAULT_PASSWORD})` : "Current password",
    password: "New password",
    confirm: "Type the new password again",
  };

  return (
    <form action={action} className="space-y-4" noValidate aria-label="Change password">
      {FIELDS.map((f, i) => {
        const error = state.fieldErrors?.[f.name];
        const hint = "hint" in f ? f.hint : undefined;
        return (
          <div key={f.name} className="space-y-1.5">
            <Label htmlFor={f.name}>{labels[f.name]}</Label>
            <Input
              id={f.name}
              name={f.name}
              type="password"
              autoComplete={f.autoComplete}
              autoFocus={i === 0}
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${f.name}-error` : hint ? `${f.name}-hint` : undefined}
            />
            {error ? (
              <p id={`${f.name}-error`} className="text-sm text-destructive">
                {error}
              </p>
            ) : (
              hint && (
                <p id={`${f.name}-hint`} className="text-xs text-muted-foreground">
                  {hint}
                </p>
              )
            )}
          </div>
        );
      })}

      {state.error && !state.fieldErrors && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}

      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending && <LoaderCircle className="animate-spin" data-icon="inline-start" />}
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
