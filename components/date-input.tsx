"use client";

import { useState, type ComponentProps } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isoToDDMMYYYY } from "@/lib/bills/schema";
import { parseDDMMYYYY, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

type Props = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  /** DD/MM/YYYY text (may be incomplete while typing). */
  value: string;
  onChange: (value: string) => void;
  /** Latest selectable date, yyyy-mm-dd (calendar only). */
  maxISO?: string;
  invalid?: boolean;
};

/**
 * Tidies typed dates on blur:
 *   "05122026" → "05/12/2026", "5/12" → "05/12/<this year>",
 *   "5-12-26" → "05/12/2026", "t" → today.
 */
export function normalizeDateText(text: string, now = new Date()): string {
  const t = text.trim();
  if (!t) return "";
  if (/^t(oday)?$/i.test(t)) return isoToDDMMYYYY(todayISO(now));
  if (/^\d{8}$/.test(t)) return `${t.slice(0, 2)}/${t.slice(2, 4)}/${t.slice(4)}`;
  const parts = t.split(/[/.\-\s]+/);
  if (parts.length < 2 || parts.length > 3 || !parts.every((p) => /^\d+$/.test(p))) return t;
  const [d, m] = parts;
  let y = parts[2] ?? todayISO(now).slice(0, 4);
  if (y.length === 2) y = `20${y}`;
  const candidate = `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
  return parseDDMMYYYY(candidate) ? candidate : t;
}

/** Keyboard-first DD/MM/YYYY date field with an optional calendar picker. */
export function DateInput({ value, onChange, onBlur, maxISO, invalid, className, disabled, ...props }: Props) {
  const [open, setOpen] = useState(false);
  const iso = parseDDMMYYYY(value);
  const selected = iso ? new Date(`${iso}T00:00:00`) : undefined;
  const max = maxISO ? new Date(`${maxISO}T00:00:00`) : undefined;

  return (
    <div className={cn("relative", className)}>
      <Input
        {...props}
        disabled={disabled}
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/YYYY"
        maxLength={10}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => {
          const tidy = normalizeDateText(value);
          if (tidy !== value) onChange(tidy);
          onBlur?.(e);
        }}
        className="pr-9"
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            tabIndex={-1}
            disabled={disabled}
            aria-label="Open calendar"
            className="absolute top-1/2 right-1 -translate-y-1/2"
          >
            <CalendarDays />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected ?? max}
            disabled={max ? { after: max } : undefined}
            onSelect={(date) => {
              if (!date) return;
              const y = date.getFullYear();
              const m = String(date.getMonth() + 1).padStart(2, "0");
              const d = String(date.getDate()).padStart(2, "0");
              onChange(`${d}/${m}/${y}`);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
