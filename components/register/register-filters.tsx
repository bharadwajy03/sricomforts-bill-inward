"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Combobox, type ComboOption } from "@/components/combobox";
import { DateInput, normalizeDateText } from "@/components/date-input";
import type { BillFormMasters } from "@/components/bills/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BILL_STATUS_LABELS, STATUS_ORDER, isoToDDMMYYYY } from "@/lib/bills/schema";
import { hasFilters, parseRegisterFilters, toQueryString, type RegisterFilters } from "@/lib/bills/register";
import { monthStartISO, parseDDMMYYYY, todayISO } from "@/lib/format";
import { SETTLEMENT_MODE_LABELS, STAFF_ROLE_LABELS, optionsFrom } from "@/lib/masters/options";

const ALL = "__all__";

type Range = { label: string; from: string; to: string };

/** Quick date ranges, computed in India time. */
function quickRanges(now = new Date()): Range[] {
  const today = todayISO(now);
  const shift = (iso: string, days: number) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const monthStart = monthStartISO(now);
  const lastMonthEnd = shift(monthStart, -1);
  const lastMonthStart = `${lastMonthEnd.slice(0, 7)}-01`;
  return [
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: shift(today, -1), to: shift(today, -1) },
    { label: "Last 7 days", from: shift(today, -6), to: today },
    { label: "This month", from: monthStart, to: today },
    { label: "Last month", from: lastMonthStart, to: lastMonthEnd },
    { label: "This year", from: `${today.slice(0, 4)}-01-01`, to: today },
  ];
}

/**
 * Inward Register filters (PRD §3.F). Every change is written to the URL, so
 * a filtered view can be bookmarked, shared, refreshed and exported as-is.
 */
export function RegisterFiltersBar({ filters, masters }: { filters: RegisterFilters; masters: BillFormMasters }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  // The filters the URL is heading to. Set at once on every change made here,
  // so the delayed text-box update never writes back filters just replaced.
  const latest = useRef(filters);

  function apply(next: Partial<RegisterFilters>) {
    const merged = { ...filters, ...next };
    latest.current = merged;
    startTransition(() => router.replace(`${pathname}${toQueryString(merged)}`, { scroll: false }));
  }

  // ---- Text inputs: local state, written to the URL after a short pause ----
  const [gs, setGs] = useState(filters.gs ?? "");
  const [q, setQ] = useState(filters.q ?? "");
  const [from, setFrom] = useState(isoToDDMMYYYY(filters.from));
  const [to, setTo] = useState(isoToDDMMYYYY(filters.to));
  // When the URL changes from outside (back button, "Clear all filters" link),
  // bring the text boxes in line with it.
  const [seen, setSeen] = useState(filters);
  if (seen !== filters) {
    setSeen(filters);
    if (seen.q !== filters.q && (filters.q ?? "") !== q.trim()) setQ(filters.q ?? "");
    if (seen.gs !== filters.gs && (filters.gs ?? "") !== gs.trim()) setGs(filters.gs ?? "");
    if (seen.from !== filters.from && filters.from !== parseDDMMYYYY(from)) setFrom(isoToDDMMYYYY(filters.from));
    if (seen.to !== filters.to && filters.to !== parseDDMMYYYY(to)) setTo(isoToDDMMYYYY(filters.to));
  }
  useEffect(() => {
    latest.current = filters;
  }, [filters]);

  useEffect(() => {
    const value = gs.trim() || null;
    const valueQ = q.trim() || null;
    if (value === latest.current.gs && valueQ === latest.current.q) return;
    const t = setTimeout(() => {
      const merged = { ...latest.current, gs: value, q: valueQ };
      latest.current = merged;
      startTransition(() => router.replace(`${pathname}${toQueryString(merged)}`, { scroll: false }));
    }, 400);
    return () => clearTimeout(t);
  }, [gs, q, pathname, router]);

  function applyDates(rawFrom: string, rawTo: string) {
    const nextFrom = normalizeDateText(rawFrom);
    const nextTo = normalizeDateText(rawTo);
    const f = nextFrom.trim() ? parseDDMMYYYY(nextFrom) : null;
    const t = nextTo.trim() ? parseDDMMYYYY(nextTo) : null;
    // Wait until both typed dates are complete and valid.
    if ((nextFrom.trim() && !f) || (nextTo.trim() && !t)) return;
    if (f === filters.from && t === filters.to) return;
    apply({ from: f, to: t });
  }

  function clearAll() {
    setGs("");
    setQ("");
    setFrom("");
    setTo("");
    latest.current = parseRegisterFilters({});
    startTransition(() => router.replace(pathname, { scroll: false }));
  }

  // ---- Options ----
  const siteOptions = useMemo<ComboOption[]>(
    () => [
      { value: ALL, label: "All sites & office" },
      { value: "office", label: "Main Office" },
      ...masters.sites
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => ({
          value: s.id,
          label: s.name,
          hint: !s.is_active ? "inactive" : s.status === "completed" ? "completed" : s.client_name,
          group: "Sites / projects",
        })),
    ],
    [masters.sites],
  );

  const typeOptions = useMemo<ComboOption[]>(() => {
    const out: ComboOption[] = [{ value: ALL, label: "All bill types" }];
    for (const c of [...masters.categories].sort((a, b) => a.sort_order - b.sort_order)) {
      out.push({ value: `cat:${c.id}`, label: `All ${c.name}`, group: c.name });
      for (const t of masters.billTypes.filter((t) => t.category_id === c.id).sort((a, b) => a.name.localeCompare(b.name))) {
        out.push({ value: `type:${t.id}`, label: t.name, group: c.name, hint: t.is_active ? undefined : "inactive" });
      }
    }
    return out;
  }, [masters.categories, masters.billTypes]);

  const partyOptions = useMemo<ComboOption[]>(() => {
    const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);
    return [
      { value: ALL, label: "Anyone" },
      ...masters.staff.slice().sort(byName).map((s) => ({ value: `staff:${s.id}`, label: s.name, hint: STAFF_ROLE_LABELS[s.role], group: "Engineers & staff" })),
      ...masters.contractors.slice().sort(byName).map((c) => ({ value: `contractor:${c.id}`, label: c.name, group: "Contractors" })),
      ...masters.drivers.slice().sort(byName).map((d) => ({ value: `driver:${d.id}`, label: d.name, hint: d.vehicle_number ?? undefined, group: "Drivers" })),
      ...masters.partyNames.map((n) => ({ value: `name:${n}`, label: n, group: "Utility providers" })),
    ];
  }, [masters]);

  const typeValue = filters.type ? `type:${filters.type}` : filters.cat ? `cat:${filters.cat}` : ALL;
  const ranges = quickRanges();
  const activeRange = ranges.find((r) => r.from === filters.from && r.to === filters.to)?.label;

  return (
    <section aria-label="Filters" className="space-y-3 rounded-xl border bg-card p-3 md:p-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="filter-q">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="filter-q"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Inward no., bill no., party, remarks…"
              className="pl-8"
              maxLength={120}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-gs">Grow Smart No.</Label>
          <Input
            id="filter-gs"
            type="search"
            value={gs}
            onChange={(e) => setGs(e.target.value)}
            placeholder="e.g. 8841"
            className="font-mono uppercase placeholder:font-sans placeholder:normal-case"
            maxLength={40}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-site">Site / office</Label>
          <Combobox
            id="filter-site"
            value={filters.site ?? ALL}
            onChange={(v) => apply({ site: v === ALL ? null : v })}
            options={siteOptions}
            searchPlaceholder="Search sites…"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-type">Bill type</Label>
          <Combobox
            id="filter-type"
            value={typeValue}
            onChange={(v) =>
              apply(v.startsWith("type:") ? { type: v.slice(5), cat: null } : v.startsWith("cat:") ? { cat: v.slice(4), type: null } : { cat: null, type: null })
            }
            options={typeOptions}
            searchPlaceholder="Search bill types…"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-party">Party</Label>
          <Combobox
            id="filter-party"
            value={filters.party ?? ALL}
            onChange={(v) => apply({ party: v === ALL ? null : v })}
            options={partyOptions}
            searchPlaceholder="Engineer, contractor, driver…"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-status">Status</Label>
          <Select value={filters.status ?? ALL} onValueChange={(v) => apply({ status: v === ALL ? null : (v as RegisterFilters["status"]) })}>
            <SelectTrigger id="filter-status" className="w-full">
              <SelectValue>{filters.status ? BILL_STATUS_LABELS[filters.status] : "All statuses"}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              {STATUS_ORDER.map((s) => (
                <SelectItem key={s} value={s}>
                  {BILL_STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-mode">Settlement mode</Label>
          <Select value={filters.mode ?? ALL} onValueChange={(v) => apply({ mode: v === ALL ? null : (v as RegisterFilters["mode"]) })}>
            <SelectTrigger id="filter-mode" className="w-full">
              <SelectValue>{filters.mode ? SETTLEMENT_MODE_LABELS[filters.mode] : "All modes"}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All modes</SelectItem>
              {optionsFrom(SETTLEMENT_MODE_LABELS).map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="space-y-1.5">
          <Label id="label-dates">Inward date</Label>
          <div className="flex items-center gap-1.5" role="group" aria-labelledby="label-dates">
            <DateInput aria-label="From date" className="w-36" value={from} onChange={setFrom} onBlur={() => applyDates(from, to)} maxISO={todayISO()} />
            <span className="text-muted-foreground">–</span>
            <DateInput aria-label="To date" className="w-36" value={to} onChange={setTo} onBlur={() => applyDates(from, to)} maxISO={todayISO()} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 pb-1" role="group" aria-label="Quick dates">
        {ranges.map((r) => (
          <Button
            key={r.label}
            type="button"
            size="xs"
            variant={activeRange === r.label ? "default" : "outline"}
            aria-pressed={activeRange === r.label}
            onClick={() => {
              setFrom(isoToDDMMYYYY(r.from));
              setTo(isoToDDMMYYYY(r.to));
              apply({ from: r.from, to: r.to });
            }}
          >
            {r.label}
          </Button>
        ))}
        </div>
        <span className="ml-auto flex items-center gap-2 pb-1">
          {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Updating" />}
          {hasFilters(filters) && (
            <Button type="button" size="sm" variant="ghost" onClick={clearAll}>
              <X /> Clear filters
            </Button>
          )}
        </span>
      </div>
    </section>
  );
}
