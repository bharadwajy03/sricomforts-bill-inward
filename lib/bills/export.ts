import "server-only";

import ExcelJS from "exceljs";
import { BILL_STATUS_LABELS, type BillStatus } from "@/lib/bills/schema";
import type { Database } from "@/lib/database.types";
import { formatDate, formatDateTime } from "@/lib/format";
import { SETTLEMENT_MODE_LABELS } from "@/lib/masters/options";

/** A register row plus the name of the user who inwarded it (see withInwardedBy). */
export type RegisterRow = Database["public"]["Views"]["v_bill_register"]["Row"] & { inwarded_by?: string | null };

const PARTY_TYPE: Record<string, string> = {
  staff: "Engineer / Staff",
  contractor: "Contractor",
  driver: "Driver",
  utility: "Utility / Vendor",
  none: "",
};

/** Inward time (HH:MM, 24-hour) in India time. */
function istTime(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

/** yyyy-mm-dd → a Date Excel shows as that calendar day (no time-zone shift). */
function excelDate(iso: string | null) {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

type Column = {
  header: string;
  width: number;
  value: (r: RegisterRow) => string | number | Date | null;
  kind?: "date" | "money";
};

const COLUMNS: Column[] = [
  { header: "Inward No.", width: 18, value: (r) => r.inward_no },
  { header: "Inward Date", width: 12, value: (r) => excelDate(r.inward_date), kind: "date" },
  { header: "Inward Time", width: 10, value: (r) => istTime(r.inward_at) },
  { header: "Inwarded By", width: 20, value: (r) => r.inwarded_by ?? null },
  { header: "Category", width: 22, value: (r) => r.category_name },
  { header: "Bill Type", width: 26, value: (r) => r.bill_type_name },
  { header: "Applicable To", width: 13, value: (r) => (r.applicable_to === "site" ? "Site" : "Main Office") },
  { header: "Site / Project", width: 30, value: (r) => r.site_name },
  { header: "Party Type", width: 16, value: (r) => PARTY_TYPE[r.party_kind ?? "none"] ?? "" },
  { header: "Submitted By / Party", width: 26, value: (r) => r.party_name },
  { header: "Grow Smart No.", width: 18, value: (r) => r.grow_smart_no },
  { header: "Split", width: 7, value: (r) => (r.is_split ? "Yes" : "") },
  { header: "Bill No.", width: 16, value: (r) => r.bill_no },
  { header: "Bill Date", width: 12, value: (r) => excelDate(r.bill_date), kind: "date" },
  { header: "Amount (₹)", width: 15, value: (r) => (r.amount === null ? null : Number(r.amount)), kind: "money" },
  { header: "Settlement Mode", width: 22, value: (r) => (r.settlement_mode ? SETTLEMENT_MODE_LABELS[r.settlement_mode] : "") },
  { header: "Status", width: 22, value: (r) => (r.status ? BILL_STATUS_LABELS[r.status as BillStatus] : "") },
  { header: "Settled On", width: 12, value: (r) => excelDate(r.settled_on), kind: "date" },
  { header: "Payment Reference", width: 20, value: (r) => r.payment_reference },
  { header: "Attachment", width: 11, value: (r) => (r.attachment_id ? "Yes" : "No") },
  { header: "Remarks", width: 40, value: (r) => r.remarks },
];

/**
 * Indian digit grouping with the rupee sign, e.g. ₹1,25,400.00 / ₹1,25,40,000.00.
 * Excel has no lakh/crore grouping code, so literal commas are placed by
 * magnitude (the usual conditional-format technique).
 */
const INR_FORMAT = '[>=10000000]"₹"#\\,##\\,##\\,##0.00;[>=100000]"₹"#\\,##\\,##0.00;"₹"#,##0.00';
const DATE_FORMAT = "dd/mm/yyyy";

export type ExportMeta = { exportedBy: string; filters: string[]; truncated: boolean };

export async function buildRegisterXlsx(rows: RegisterRow[], meta: ExportMeta): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Sri Comforts Bill Inward Portal";
  wb.created = new Date();
  const ws = wb.addWorksheet("Inward Register", { views: [{ state: "frozen", ySplit: 5 }] });

  ws.columns = COLUMNS.map((c) => ({ width: c.width }));
  ws.getCell("A1").value = "Sri Comforts Air Products & Services — Inward Register";
  ws.getCell("A1").font = { bold: true, size: 14, color: { argb: "FF2E55A4" } };
  ws.getCell("A2").value = `Exported ${formatDateTime(new Date())} by ${meta.exportedBy} · ${rows.length} bills`;
  ws.getCell("A3").value = meta.filters.length ? `Filters: ${meta.filters.join(" · ")}` : "Filters: none (all bills)";
  if (meta.truncated) ws.getCell("A4").value = `Only the first ${rows.length} bills are included. Narrow the filters to export the rest.`;
  for (const ref of ["A2", "A3", "A4"]) ws.getCell(ref).font = { color: { argb: "FF555555" } };

  const header = ws.getRow(5);
  COLUMNS.forEach((c, i) => (header.getCell(i + 1).value = c.header));
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0872B0" } };
  header.alignment = { vertical: "middle" };

  rows.forEach((r, index) => {
    const row = ws.getRow(6 + index);
    COLUMNS.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      cell.value = c.value(r) ?? null;
      if (c.kind === "date") cell.numFmt = DATE_FORMAT;
      if (c.kind === "money") cell.numFmt = INR_FORMAT;
    });
  });

  const amountCol = COLUMNS.findIndex((c) => c.kind === "money") + 1;
  const last = 5 + rows.length;
  if (rows.length) {
    const total = ws.getRow(last + 1);
    total.getCell(1).value = "Total";
    total.getCell(amountCol).value = {
      formula: `SUM(${ws.getColumn(amountCol).letter}6:${ws.getColumn(amountCol).letter}${last})`,
      result: rows.reduce((s, r) => s + Number(r.amount ?? 0), 0),
    };
    total.getCell(amountCol).numFmt = INR_FORMAT;
    total.font = { bold: true };
  }
  ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: Math.max(last, 5), column: COLUMNS.length } };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Spreadsheet apps execute cells starting with these as formulas. */
function csvCell(value: string | number | Date | null) {
  if (value === null || value === undefined) return "";
  let s = value instanceof Date ? formatDate(value.toISOString().slice(0, 10)) : typeof value === "number" ? value.toFixed(2) : value;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** UTF-8 CSV with BOM (opens correctly in Excel); dates DD/MM/YYYY, amounts as plain rupee numbers. */
export function buildRegisterCsv(rows: RegisterRow[]): string {
  const lines = [COLUMNS.map((c) => csvCell(c.header)).join(",")];
  for (const r of rows) lines.push(COLUMNS.map((c) => csvCell(c.value(r))).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}
