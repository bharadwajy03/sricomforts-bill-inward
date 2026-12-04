"use client";

import { useRef, useState, type ReactNode } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type ComboOption = { value: string; label: string; hint?: string; group?: string; keywords?: string[] };

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  options: ComboOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Extra row under the list, e.g. "+ Add new bill type". Receives a close() callback. */
  footer?: (close: () => void) => ReactNode;
  className?: string;
  /** Lets a form library focus the field (e.g. on a validation error). */
  buttonRef?: (el: HTMLButtonElement | null) => void;
  "aria-describedby"?: string;
};

/** Moves focus to the next focusable field in the same form (Enter-to-advance). */
export function focusNextField(from: HTMLElement | null) {
  const form = from?.closest("form");
  if (!form || !from) return;
  const focusables = Array.from(
    form.querySelectorAll<HTMLElement>(
      'input:not([type="hidden"]):not([tabindex="-1"]), textarea, button[role="combobox"], button[role="radio"][aria-checked="true"], [role="switch"], [role="checkbox"], button[type="submit"]',
    ),
  ).filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null && el.getAttribute("aria-hidden") !== "true");
  const index = focusables.indexOf(from);
  focusables[index + 1]?.focus();
}

/**
 * Searchable dropdown for long master lists (sites, staff, contractors…).
 * Keyboard: Enter/Space/↓ opens, type to filter, ↑↓ to move, Enter picks and
 * jumps to the next field, Esc closes.
 */
export function Combobox({
  id,
  value,
  onChange,
  onBlur,
  options,
  placeholder = "Select…",
  searchPlaceholder = "Type to search…",
  emptyText = "No match.",
  disabled,
  invalid,
  footer,
  className,
  buttonRef,
  ...rest
}: Props) {
  const [open, setOpen] = useState(false);
  // Controlled search, so letters typed before the search box has focus are kept.
  const [search, setSearch] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const advance = useRef(false);
  const selected = options.find((o) => o.value === value);

  const groups = new Map<string, ComboOption[]>();
  for (const o of options) {
    const key = o.group ?? "";
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setSearch("");
          onBlur?.();
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          ref={(el) => {
            trigger.current = el;
            buttonRef?.(el);
          }}
          id={id}
          type="button"
          role="combobox"
          variant="outline"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={rest["aria-describedby"]}
          disabled={disabled}
          onKeyDown={(e) => {
            // Typing on the field opens the search and keeps the letters, even
            // if they arrive before the search box has taken focus.
            if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && (open || /\S/.test(e.key))) {
              e.preventDefault();
              setSearch((s) => (open ? s : "") + e.key);
              setOpen(true);
              return;
            }
            // List already open but focus still on the button (fast typists):
            // hand Enter / arrows to the search box instead of toggling closed.
            if (open && ["Enter", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) && searchInput.current) {
              e.preventDefault();
              const input = searchInput.current;
              input.focus();
              input.dispatchEvent(new KeyboardEvent("keydown", { key: e.key, bubbles: true, cancelable: true }));
            }
          }}
          className={cn(
            "h-9 w-full justify-between px-2.5 font-normal aria-invalid:border-destructive",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          <span className="truncate">{selected ? selected.label : placeholder}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) min-w-64 p-0"
        align="start"
        onCloseAutoFocus={(e) => {
          if (advance.current) {
            e.preventDefault();
            advance.current = false;
            trigger.current?.focus();
            focusNextField(trigger.current);
          }
        }}
      >
        <Command
          filter={(itemValue, search, keywords) => {
            const haystack = `${itemValue} ${(keywords ?? []).join(" ")}`.toLowerCase();
            return search
              .toLowerCase()
              .split(/\s+/)
              .every((word) => haystack.includes(word))
              ? 1
              : 0;
          }}
        >
          <CommandInput ref={searchInput} placeholder={searchPlaceholder} value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {[...groups.entries()].map(([group, items]) => (
              <CommandGroup key={group || "_"} heading={group || undefined}>
                {items.map((o) => (
                  <CommandItem
                    key={o.value}
                    value={`${o.label} ${o.value}`}
                    keywords={[o.hint ?? "", group, ...(o.keywords ?? [])]}
                    onSelect={() => {
                      onChange(o.value);
                      advance.current = true;
                      setOpen(false);
                    }}
                  >
                    <Check className={cn("size-4", o.value === value ? "opacity-100" : "opacity-0")} />
                    <span className="flex-1 truncate">{o.label}</span>
                    {o.hint && <span className="text-xs text-muted-foreground">{o.hint}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
          {footer && <div className="border-t p-1">{footer(() => setOpen(false))}</div>}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
