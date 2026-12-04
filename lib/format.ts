/**
 * Display formatting used everywhere in the portal (CLAUDE.md):
 *   money → ₹1,25,400.00 (en-IN grouping)
 *   dates → DD/MM/YYYY, always in India time (Asia/Kolkata)
 */

export const APP_TIME_ZONE = "Asia/Kolkata";

const EMPTY = "—";

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------
const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

type Numeric = number | string | null | undefined;

function toNumber(value: Numeric): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** ₹1,25,400.00 — use for every amount shown to users. */
export function formatINR(value: Numeric): string {
  const n = toNumber(value);
  return n === null ? EMPTY : inrFormatter.format(n);
}

/** ₹1,25,400 — compact form for chart axes and KPI cards. */
export function formatINRWhole(value: Numeric): string {
  const n = toNumber(value);
  return n === null ? EMPTY : inrWholeFormatter.format(n);
}

/** 1,25,400 — plain Indian digit grouping (counts, man-days). */
export function formatNumber(value: Numeric, fractionDigits = 0): string {
  const n = toNumber(value);
  return n === null
    ? EMPTY
    : n.toLocaleString("en-IN", {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      });
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

const istParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function partsIST(date: Date) {
  const p = Object.fromEntries(istParts.formatToParts(date).map((x) => [x.type, x.value]));
  return { y: p.year, m: p.month, d: p.day, hh: p.hour, mm: p.minute };
}

function toDate(value: string | Date): Date | null {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * DD/MM/YYYY.
 * - `date` columns ("2026-12-05") are formatted as-is, never shifted by time zone.
 * - Timestamps are shown as the calendar date in India.
 */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return EMPTY;
  if (typeof value === "string") {
    const m = DATE_ONLY.exec(value);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = toDate(value);
  if (!d) return EMPTY;
  const { y, m, d: day } = partsIST(d);
  return `${day}/${m}/${y}`;
}

/** DD/MM/YYYY, hh:mm am/pm in India time — for inward timestamps. */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return EMPTY;
  const d = toDate(value);
  if (!d) return EMPTY;
  const { y, m, d: day, hh, mm } = partsIST(d);
  const h = Number(hh);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${day}/${m}/${y}, ${String(h12).padStart(2, "0")}:${mm} ${h < 12 ? "am" : "pm"}`;
}

/** Today's date in India as YYYY-MM-DD (value for date inputs and `date` columns). */
export function todayISO(now: Date = new Date()): string {
  const { y, m, d } = partsIST(now);
  return `${y}-${m}-${d}`;
}

/** First day of the month (YYYY-MM-01) in India for the given instant. */
export function monthStartISO(now: Date = new Date()): string {
  const { y, m } = partsIST(now);
  return `${y}-${m}-01`;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-12-01" → "December 2026" */
export function formatMonth(value: string | null | undefined): string {
  if (!value) return EMPTY;
  const m = /^(\d{4})-(\d{2})/.exec(value);
  if (!m) return EMPTY;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${month} ${m[1]}` : EMPTY;
}

/** "05/12/2026" → "2026-12-05"; returns null when the input is not a real date. */
export function parseDDMMYYYY(value: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// File sizes
// ---------------------------------------------------------------------------

/** 4.2 MB / 185 KB — used by the compression badge. */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return EMPTY;
  if (bytes >= 1024 * 1024) return `${formatNumber(bytes / (1024 * 1024), 1)} MB`;
  return `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

/** Same, from a KB value stored in the database. */
export function formatKB(kb: Numeric): string {
  const n = toNumber(kb);
  return n === null ? EMPTY : formatFileSize(n * 1024);
}
