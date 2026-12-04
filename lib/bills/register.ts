import type { Database } from "@/lib/database.types";
import { STATUS_ORDER, type BillStatus, type PartyKind, type SettlementMode } from "@/lib/bills/schema";

/**
 * Inward Register filters ⇄ URL search params ⇄ search_bills() arguments.
 * Shared by the register page, its filter bar and the export route so all
 * three always mean the same thing.
 *
 * URL keys: from, to (yyyy-mm-dd), site (uuid | "office"), cat, type,
 * party ("staff:<id>" | "contractor:<id>" | "driver:<id>" | "name:<text>"),
 * status, mode, gs, q, page.
 */
export type RegisterFilters = {
  from: string | null;
  to: string | null;
  site: string | null;
  cat: string | null;
  type: string | null;
  party: string | null;
  status: BillStatus | null;
  mode: SettlementMode | null;
  gs: string | null;
  q: string | null;
};

export const FILTER_KEYS = ["from", "to", "site", "cat", "type", "party", "status", "mode", "gs", "q"] as const;

export const PAGE_SIZE = 50;
/** Exports are capped to keep the server responsive. */
export const EXPORT_LIMIT = 20_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MODES: SettlementMode[] = ["credit_pay_later", "engineer_reimbursement", "office_cash_upi", "monthly_settlement"];

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function read(params: Params, key: string): string | null {
  const raw = params instanceof URLSearchParams ? params.get(key) : params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, 120) : null;
}

const validDate = (v: string | null) => (v && ISO_DATE.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
const validId = (v: string | null) => (v && UUID.test(v) ? v : null);

function validParty(v: string | null): string | null {
  if (!v) return null;
  const match = /^(staff|contractor|driver):(.+)$/.exec(v);
  if (match) return validId(match[2]) ? v : null;
  return v.startsWith("name:") && v.length > 5 ? v : null;
}

/** Parses (and sanitises) filters from the URL. Unknown or malformed values are ignored. */
export function parseRegisterFilters(params: Params): RegisterFilters {
  const site = read(params, "site");
  const party = read(params, "party");
  const status = read(params, "status");
  const mode = read(params, "mode");
  return {
    from: validDate(read(params, "from")),
    to: validDate(read(params, "to")),
    site: site === "office" ? "office" : validId(site),
    cat: validId(read(params, "cat")),
    type: validId(read(params, "type")),
    party: validParty(party),
    status: STATUS_ORDER.includes(status as BillStatus) ? (status as BillStatus) : null,
    mode: MODES.includes(mode as SettlementMode) ? (mode as SettlementMode) : null,
    gs: read(params, "gs"),
    q: read(params, "q"),
  };
}

export function readPage(params: Params): number {
  const page = Number(read(params, "page") ?? "1");
  return Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1;
}

type SearchArgs = Database["public"]["Functions"]["search_bills"]["Args"];

/** Filters → search_bills() / search_bills_totals() arguments. */
export function toSearchArgs(f: RegisterFilters): SearchArgs {
  let partyKind: PartyKind | undefined;
  let partyId: string | undefined;
  let partyName: string | undefined;
  if (f.party?.startsWith("name:")) {
    partyKind = "utility";
    partyName = f.party.slice(5);
  } else if (f.party) {
    const [kind, id] = f.party.split(":");
    partyKind = kind as PartyKind;
    partyId = id;
  }
  return {
    p_from: f.from ?? undefined,
    p_to: f.to ?? undefined,
    p_site: f.site ?? undefined,
    p_category: f.cat ?? undefined,
    p_bill_type: f.type ?? undefined,
    p_party_kind: partyKind,
    p_party_id: partyId,
    p_party_name: partyName,
    p_status: f.status ?? undefined,
    p_settlement: f.mode ?? undefined,
    p_gs: f.gs ?? undefined,
    p_q: f.q ?? undefined,
  };
}

/** Filters → URL query string (only the set ones, in a stable order). */
export function toQueryString(f: Partial<RegisterFilters>, extra: Record<string, string | number | null> = {}): string {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = f[key];
    if (value) params.set(key, value);
  }
  for (const [key, value] of Object.entries(extra)) if (value !== null && value !== "") params.set(key, String(value));
  const s = params.toString();
  return s ? `?${s}` : "";
}

export const hasFilters = (f: RegisterFilters) => FILTER_KEYS.some((k) => f[k] !== null);
