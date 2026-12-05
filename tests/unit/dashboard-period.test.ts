import { describe, expect, it } from "vitest";
import { resolvePeriod } from "@/lib/dashboard/period";

// 05/12/2026 at 00:30 in India = 04/12/2026 19:00 UTC: periods follow the India date.
const NOW = new Date("2026-12-04T19:00:00Z");
const range = (key?: string) => {
  const p = resolvePeriod(key, NOW);
  return [p.key, p.from, p.to];
};

describe("dashboard periods (India dates)", () => {
  it("defaults to this month", () => {
    expect(range()).toEqual(["month", "2026-12-01", "2026-12-05"]);
    expect(range("nonsense")).toEqual(["month", "2026-12-01", "2026-12-05"]);
  });
  it("computes the other ranges", () => {
    expect(range("today")).toEqual(["today", "2026-12-05", "2026-12-05"]);
    expect(range("7d")).toEqual(["7d", "2026-11-29", "2026-12-05"]);
    expect(range("last-month")).toEqual(["last-month", "2026-11-01", "2026-11-30"]);
    expect(range("year")).toEqual(["year", "2026-01-01", "2026-12-05"]);
    expect(range("all")).toEqual(["all", null, null]);
  });
  it("handles January (last month is December of the previous year)", () => {
    const p = resolvePeriod("last-month", new Date("2027-01-10T06:00:00Z"));
    expect([p.from, p.to]).toEqual(["2026-12-01", "2026-12-31"]);
  });
});
