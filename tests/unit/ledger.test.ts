import { describe, expect, it } from "vitest";
import { daysBetween } from "@/lib/ledger/days";
import { makeSettleSchema, parseLedgerParty } from "@/lib/ledger/schema";

const ID = "55555555-0000-4000-8000-000000000001";
const NOW = new Date("2026-12-05T06:30:00Z"); // 05/12/2026, noon in India

describe("credit ledger helpers", () => {
  it("reads the party from the URL", () => {
    expect(parseLedgerParty(`contractor:${ID}`)).toEqual({ kind: "contractor", id: ID });
    expect(parseLedgerParty(`driver:${ID.toUpperCase()}`)).toEqual({ kind: "driver", id: ID });
    expect(parseLedgerParty(`staff:${ID}`)).toBeNull();
    expect(parseLedgerParty("contractor:nope")).toBeNull();
    expect(parseLedgerParty(undefined)).toBeNull();
  });

  it("counts calendar days", () => {
    expect(daysBetween("2026-11-15", "2026-12-05")).toBe(20);
    expect(daysBetween("2026-12-05", "2026-12-05")).toBe(0);
  });

  it("validates a settlement", () => {
    const schema = makeSettleSchema(NOW);
    expect(schema.parse({ bill_ids: [ID], paid_on: "05/12/2026", payment_reference: " UTR-1 ", notes: " " })).toEqual({
      bill_ids: [ID],
      paid_on: "2026-12-05",
      payment_reference: "UTR-1",
      notes: null,
    });
    const errors = (v: object) =>
      schema.safeParse({ bill_ids: [ID], paid_on: "05/12/2026", payment_reference: "UTR-1", notes: "", ...v }).error?.issues[0]?.message;
    expect(errors({ paid_on: "06/12/2026" })).toBe("The payment date cannot be in the future.");
    expect(errors({ paid_on: "31/02/2026" })).toBe("Enter the payment date as DD/MM/YYYY.");
    expect(errors({ payment_reference: "  " })).toMatch(/payment reference/);
    expect(errors({ bill_ids: [] })).toBe("Select at least one bill to settle.");
  });
});
