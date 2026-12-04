import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  formatINR,
  formatINRWhole,
  formatKB,
  formatMonth,
  formatNumber,
  monthStartISO,
  parseDDMMYYYY,
  todayISO,
} from "@/lib/format";

describe("formatINR (CLAUDE.md: ₹ with en-IN grouping)", () => {
  it("uses Indian lakh/crore grouping and two decimals", () => {
    expect(formatINR(125400)).toBe("₹1,25,400.00");
    expect(formatINR(12345678.9)).toBe("₹1,23,45,678.90");
    expect(formatINR(640)).toBe("₹640.00");
    expect(formatINR(0)).toBe("₹0.00");
  });
  it("accepts numeric strings from the database", () => {
    expect(formatINR("86300.5")).toBe("₹86,300.50");
  });
  it("shows a dash for missing values", () => {
    expect(formatINR(null)).toBe("—");
    expect(formatINR(undefined)).toBe("—");
    expect(formatINR("abc")).toBe("—");
  });
  it("has a whole-rupee variant for charts", () => {
    expect(formatINRWhole(125400.4)).toBe("₹1,25,400");
  });
});

describe("formatNumber", () => {
  it("groups the Indian way", () => {
    expect(formatNumber(125400)).toBe("1,25,400");
    expect(formatNumber(192.5, 1)).toBe("192.5");
  });
});

describe("formatDate (CLAUDE.md: DD/MM/YYYY)", () => {
  it("formats date-only values without shifting the day", () => {
    expect(formatDate("2026-12-05")).toBe("05/12/2026");
    expect(formatDate("2026-01-01")).toBe("01/01/2026");
  });
  it("formats timestamps as the calendar date in India", () => {
    // 20:00 UTC on 4 Dec is 01:30 on 5 Dec in India.
    expect(formatDate("2026-12-04T20:00:00Z")).toBe("05/12/2026");
    expect(formatDate(new Date("2026-12-04T10:00:00Z"))).toBe("04/12/2026");
  });
  it("shows a dash for missing or invalid values", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not a date")).toBe("—");
  });
});

describe("formatDateTime", () => {
  it("shows India time with am/pm", () => {
    expect(formatDateTime("2026-12-05T08:45:00Z")).toBe("05/12/2026, 02:15 pm");
    expect(formatDateTime("2026-12-04T18:35:00Z")).toBe("05/12/2026, 12:05 am");
    expect(formatDateTime("2026-12-05T06:30:00Z")).toBe("05/12/2026, 12:00 pm");
  });
});

describe("India-time helpers", () => {
  it("todayISO and monthStartISO use Asia/Kolkata", () => {
    const lateEveningUTC = new Date("2026-12-31T19:00:00Z"); // 1 Jan 2027, 00:30 IST
    expect(todayISO(lateEveningUTC)).toBe("2027-01-01");
    expect(monthStartISO(lateEveningUTC)).toBe("2027-01-01");
  });
  it("formatMonth", () => {
    expect(formatMonth("2026-12-01")).toBe("December 2026");
    expect(formatMonth("bad")).toBe("—");
  });
  it("parseDDMMYYYY validates real dates", () => {
    expect(parseDDMMYYYY("05/12/2026")).toBe("2026-12-05");
    expect(parseDDMMYYYY("5/1/2026")).toBe("2026-01-05");
    expect(parseDDMMYYYY("31/02/2026")).toBeNull();
    expect(parseDDMMYYYY("2026-12-05")).toBeNull();
  });
});

describe("file sizes (compression badge)", () => {
  it("formats MB and KB", () => {
    expect(formatFileSize(4.2 * 1024 * 1024)).toBe("4.2 MB");
    expect(formatFileSize(185 * 1024)).toBe("185 KB");
    expect(formatFileSize(200)).toBe("1 KB");
    expect(formatKB(1536)).toBe("1.5 MB");
  });
});
