import { describe, expect, it } from "vitest";
import { normalizeDateText } from "@/components/date-input";
import { makeBillSchema, parseAmount, type BillFormValues, type BillTypeRule } from "@/lib/bills/schema";

const NOW = new Date("2026-12-05T10:00:00+05:30");

const petrol: BillTypeRule = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Petrol/Fuel Bill",
  requires_site: true,
  grow_smart_requirement: "mandatory",
  party_kind: "staff",
  is_attendance: false,
  is_active: true,
};
const water: BillTypeRule = { ...petrol, id: "22222222-2222-4222-8222-222222222222", name: "Water Bill", requires_site: false, grow_smart_requirement: "optional", party_kind: "utility" };
const attendance: BillTypeRule = { ...petrol, id: "33333333-3333-4333-8333-333333333333", name: "Attendance", is_attendance: true, grow_smart_requirement: "optional" };
const types = new Map([petrol, water, attendance].map((t) => [t.id, t]));

const base: BillFormValues = {
  bill_type_id: petrol.id,
  applicable_to: "site",
  site_id: "44444444-0000-4000-8000-000000000001",
  party_id: "33333333-0000-4000-8000-000000000003",
  party_name: "",
  grow_smart_no: " gs-2026-1 ",
  is_split: false,
  bill_no: "",
  bill_date: "04/12/2026",
  amount: "1,250.50",
  settlement_mode: "engineer_reimbursement",
  status: "inwarded",
  settled_on: "",
  payment_reference: "",
  remarks: "",
  inward_date: "",
  inward_time: "",
};

const clerkNew = makeBillSchema({ billTypes: types, role: "clerk", isNew: true, now: NOW });
const errorsOf = (v: Partial<BillFormValues>, schema = clerkNew) => {
  const r = schema.safeParse({ ...base, ...v });
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
};

describe("bill form rules", () => {
  it("turns a valid petrol bill into a bills row", () => {
    const row = clerkNew.parse(base);
    expect(row).toMatchObject({
      staff_id: base.party_id,
      contractor_id: null,
      party_name: null,
      grow_smart_no: "GS-2026-1",
      bill_date: "2026-12-04",
      amount: 1250.5,
      inward_at: null,
      settled_on: null,
    });
  });

  it("applies the bill type rules", () => {
    expect(errorsOf({ grow_smart_no: "" }).grow_smart_no).toMatch(/mandatory/);
    expect(errorsOf({ applicable_to: "office", site_id: "" }).applicable_to).toMatch(/must be linked to a site/);
    expect(errorsOf({ party_id: "" }).party_id).toBe("Choose the engineer / staff member.");
    expect(errorsOf({ bill_type_id: water.id, applicable_to: "office", site_id: "", party_name: " " }).party_name).toMatch(/utility provider/);
    expect(errorsOf({ bill_type_id: attendance.id }).bill_type_id).toMatch(/Labor Attendance/);
  });

  it("checks dates, amount and the inward time window", () => {
    expect(errorsOf({ bill_date: "06/12/2026" }).bill_date).toBe("Bill date cannot be after the inward date.");
    expect(errorsOf({ bill_date: "31/02/2026" }).bill_date).toMatch(/DD\/MM\/YYYY/);
    expect(errorsOf({ amount: "0" }).amount).toMatch(/more than ₹0/);
    expect(errorsOf({ amount: "12.345" }).amount).toMatch(/valid amount/);
    expect(errorsOf({ inward_date: "06/12/2026", inward_time: "09:00" }).inward_date).toMatch(/future/);
    expect(errorsOf({ inward_date: "01/10/2026", inward_time: "09:00", bill_date: "01/10/2026" }).inward_date).toMatch(/31 days/);
    const backdated = clerkNew.parse({ ...base, inward_date: "03/12/2026", inward_time: "9:05", bill_date: "02/12/2026" });
    expect(backdated.inward_at).toBe("2026-12-03T09:05:00+05:30");
  });

  it("limits statuses by role and requires settlement details", () => {
    expect(errorsOf({ status: "approved_for_payment" }).status).toBe("Only an admin can approve or settle bills.");
    expect(errorsOf({ status: "matched_grow_smart", bill_type_id: water.id, applicable_to: "office", site_id: "", party_name: "Bisleri", grow_smart_no: "" }).grow_smart_no).toMatch(/before marking/);
    const admin = makeBillSchema({ billTypes: types, role: "admin", isNew: true, now: NOW });
    expect(Object.keys(errorsOf({ status: "settled" }, admin))).toEqual(expect.arrayContaining(["settled_on", "payment_reference"]));
    const row = admin.parse({ ...base, status: "settled", settled_on: "05/12/2026", payment_reference: " UTR-1 " });
    expect(row).toMatchObject({ status: "settled", settled_on: "2026-12-05", payment_reference: "UTR-1" });
  });

  it("parses Indian-formatted amounts", () => {
    expect(parseAmount("₹ 1,25,400.00")).toBe(125400);
    expect(parseAmount("12.5")).toBe(12.5);
    expect(parseAmount("1.234")).toBeNaN();
  });
});

describe("date shortcuts", () => {
  it("tidies typed dates", () => {
    expect(normalizeDateText("05122026", NOW)).toBe("05/12/2026");
    expect(normalizeDateText("5/12", NOW)).toBe("05/12/2026");
    expect(normalizeDateText("5-12-26", NOW)).toBe("05/12/2026");
    expect(normalizeDateText("t", NOW)).toBe("05/12/2026");
    expect(normalizeDateText("31/02/2026", NOW)).toBe("31/02/2026"); // left for the validator to reject
  });
});
