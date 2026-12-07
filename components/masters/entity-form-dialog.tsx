"use client";

import { useState } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { ActionResult } from "@/app/(portal)/masters/actions";
import { generatePassword } from "@/lib/masters/schemas";

export type FormValues = Record<string, string | boolean>;

export type FieldDef = {
  name: string;
  label: string;
  description?: string;
  placeholder?: string;
  required?: boolean;
  /** Shown but not editable (e.g. system-defined settings). */
  disabled?: boolean;
} & (
  | { kind: "text"; inputMode?: "text" | "numeric" | "decimal" | "tel"; uppercase?: boolean; maxLength?: number; prefix?: string }
  | {
      kind: "select";
      options: { value: string; label: string }[];
      /** Shown (and the list disabled) when there is nothing to choose yet. */
      emptyMessage?: string;
    }
  | { kind: "switch" }
  | { kind: "password" }
);

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  fields: FieldDef[];
  defaultValues: FormValues;
  schema: z.ZodType<unknown, FormValues>;
  submitLabel: string;
  onSubmit: (values: FormValues) => Promise<ActionResult>;
  /** Called after a successful save with the values that were sent (and the new id, when created). */
  onSaved?: (values: FormValues, id?: string) => void;
};

/**
 * Add/Edit dialog for a master record. Validates in the browser with the same
 * zod schema the server action uses, shows server-side field errors, and
 * confirms with a toast.
 */
export function EntityFormDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* Re-mounted on every open so the form starts from fresh values. */}
        {props.open && <EntityForm {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function EntityForm({ onOpenChange, title, description, fields, defaultValues, schema, submitLabel, onSubmit, onSaved }: Props) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<FormValues>({
    defaultValues,
    mode: "onTouched",
    resolver: zodResolver(schema) as unknown as Resolver<FormValues>,
  });
  const submitting = form.formState.isSubmitting;

  const submit = form.handleSubmit(async () => {
    setFormError(null);
    const values = form.getValues();
    let result: ActionResult;
    try {
      result = await onSubmit(values);
    } catch {
      result = { ok: false, error: "Could not reach the server. Check your connection and try again." };
    }
    if (result.ok) {
      toast.success(result.message);
      onOpenChange(false);
      onSaved?.(values, result.id);
      return;
    }
    setFormError(result.error);
    for (const [name, message] of Object.entries(result.fieldErrors ?? {})) {
      form.setError(name, { type: "server", message }, { shouldFocus: true });
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>

      <FieldGroup className="gap-4">
        {fields.map((def) => (
          <Controller
            key={def.name}
            name={def.name}
            control={form.control}
            render={({ field, fieldState }) => {
              const id = `field-${def.name}`;
              const invalid = fieldState.invalid;
              const label = (
                <FieldLabel htmlFor={id}>
                  {def.label}
                  {def.required && <span className="text-destructive" aria-hidden>*</span>}
                </FieldLabel>
              );

              if (def.kind === "switch") {
                return (
                  <Field orientation="horizontal" data-invalid={invalid} className="rounded-lg border p-3">
                    <FieldContent>
                      {label}
                      {def.description && <FieldDescription>{def.description}</FieldDescription>}
                    </FieldContent>
                    <Switch
                      id={id}
                      checked={field.value === true}
                      onCheckedChange={field.onChange}
                      onBlur={field.onBlur}
                      disabled={submitting || def.disabled}
                    />
                  </Field>
                );
              }

              return (
                <Field data-invalid={invalid}>
                  {label}
                  {def.kind === "select" ? (
                    <Select
                      value={String(field.value)}
                      onValueChange={(v) => {
                        field.onChange(v);
                        field.onBlur();
                      }}
                      disabled={submitting || def.disabled || def.options.length === 0}
                    >
                      <SelectTrigger id={id} className="w-full" aria-invalid={invalid} onBlur={field.onBlur}>
                        <SelectValue
                          placeholder={def.options.length === 0 ? (def.emptyMessage ?? "Nothing to choose yet") : (def.placeholder ?? "Select…")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {def.options.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : def.kind === "password" ? (
                    <div className="flex gap-2">
                      <Input
                        id={id}
                        name={field.name}
                        ref={field.ref}
                        value={String(field.value)}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        aria-invalid={invalid}
                        autoComplete="new-password"
                        spellCheck={false}
                        className="font-mono"
                        disabled={submitting || def.disabled}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => form.setValue(def.name, generatePassword(), { shouldValidate: true })}
                        disabled={submitting || def.disabled}
                      >
                        <KeyRound /> Generate
                      </Button>
                    </div>
                  ) : (
                    <div className="relative">
                      {def.prefix && (
                        <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
                          {def.prefix}
                        </span>
                      )}
                      <Input
                        id={id}
                        name={field.name}
                        ref={field.ref}
                        value={String(field.value)}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        aria-invalid={invalid}
                        placeholder={def.placeholder}
                        inputMode={def.inputMode}
                        maxLength={def.maxLength}
                        autoComplete="off"
                        className={[def.uppercase ? "uppercase" : "", def.prefix ? "pl-6" : ""].join(" ")}
                        disabled={submitting || def.disabled}
                      />
                    </div>
                  )}
                  {def.description && <FieldDescription>{def.description}</FieldDescription>}
                  {invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              );
            }}
          />
        ))}
      </FieldGroup>

      {formError && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Loader2 className="animate-spin" />}
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
