import { z } from "zod";
import { USERNAME_PATTERN } from "@/lib/auth/username";

/**
 * Validation for the Master Data forms. The same schema runs in the browser
 * (instant field errors) and again in the server action, so nothing reaches
 * the database unchecked. Form values are always strings/booleans; each
 * schema turns them into the exact shape of the table row. The database
 * keeps its own CHECK constraints as the last line of defence.
 */

/** Value used by <Select> for "nothing chosen" (Radix forbids ""). */
export const NONE = "__none__";

const required = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .min(min, `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be at most ${max} characters.`);

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters.`)
    .transform((v) => v || null);

const optionalId = z
  .string()
  .transform((v) => (v && v !== NONE ? v : null))
  .refine((v) => v === null || z.uuid().safeParse(v).success, "Choose a valid option.");

const requiredId = (label: string) =>
  z.string().refine((v) => v !== NONE && z.uuid().safeParse(v).success, `Choose a ${label}.`);

/** Indian mobile: accepts "98480 12345", "+91 98480-12345", "098480 12345". */
export function normalizeMobile(value: string): string {
  let digits = value.replace(/[\s()-]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

const optionalMobile = z
  .string()
  .trim()
  .transform((v) => (v ? normalizeMobile(v) : null))
  .refine((v) => v === null || /^[6-9][0-9]{9}$/.test(v), "Enter a 10-digit mobile number (starts with 6–9).");

function enumValue<const T extends readonly [string, ...string[]]>(values: T, message: string) {
  return z.string().refine((v): v is T[number] => (values as readonly string[]).includes(v), message);
}

// ---------------------------------------------------------------------------

export const categorySchema = z.object({
  name: required("Category name", 2, 80),
  sort_order: z
    .string()
    .trim()
    .transform((v) => (v === "" ? 0 : Number(v)))
    .refine((v) => Number.isInteger(v) && v >= 0 && v <= 9999, "Enter a whole number from 0 to 9999."),
});

export const billTypeSchema = z
  .object({
    category_id: requiredId("category"),
    name: required("Bill type name", 2, 80),
    requires_site: z.boolean(),
    gs_mandatory: z.boolean(),
    party_kind: enumValue(["staff", "contractor", "driver", "utility", "none"] as const, "Choose who submits this bill."),
    default_settlement_mode: z
      .string()
      .refine(
        (v) => [NONE, "credit_pay_later", "engineer_reimbursement", "office_cash_upi", "monthly_settlement"].includes(v),
        "Choose a settlement mode.",
      ),
  })
  .transform(({ gs_mandatory, default_settlement_mode, ...rest }) => ({
    ...rest,
    grow_smart_requirement: gs_mandatory ? ("mandatory" as const) : ("optional" as const),
    default_settlement_mode:
      default_settlement_mode === NONE
        ? null
        : (default_settlement_mode as "credit_pay_later" | "engineer_reimbursement" | "office_cash_upi" | "monthly_settlement"),
  }));

export const siteSchema = z.object({
  name: required("Site name", 2, 120),
  client_name: required("Client name", 2, 120),
  location: optionalText("Location", 200),
  project_engineer_id: optionalId,
  status: enumValue(["active", "completed"] as const, "Choose a status."),
});

export const staffSchema = z.object({
  employee_id: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
    .refine((v) => v.length >= 2 && v.length <= 20, "Employee ID must be 2–20 characters."),
  name: required("Name", 2, 100),
  role: enumValue(["site_engineer", "project_engineer", "office_staff"] as const, "Choose a role."),
  phone: optionalMobile,
});

export const contractorSchema = z.object({
  name: required("Company name", 2, 120),
  contact_person: optionalText("Contact person", 100),
  phone: z
    .string()
    .trim()
    .transform((v) => v || null)
    .refine((v) => v === null || /^[0-9+ -]{6,15}$/.test(v), "Enter a valid phone number (6–15 digits)."),
  gstin: z
    .string()
    .transform((v) => v.toUpperCase().replace(/\s+/g, "") || null)
    .refine(
      (v) => v === null || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v),
      "Enter a valid 15-character GSTIN (e.g. 36AABCS1234F1Z5) or leave it empty.",
    ),
  credit_terms_days: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 365), "Enter 0–365 days, or leave empty."),
});

export const driverSchema = z.object({
  name: required("Driver name", 2, 100),
  phone: optionalMobile,
  vehicle_number: z
    .string()
    .transform((v) => v.toUpperCase().replace(/[\s-]/g, "") || null)
    .refine((v) => v === null || /^[A-Z0-9]{6,12}$/.test(v), "Enter a vehicle number like TS09AB1234."),
  settlement_type: enumValue(["per_trip", "per_day", "monthly"] as const, "Choose a settlement type."),
  rate_amount: z
    .string()
    .transform((v) => v.replace(/[₹,\s]/g, ""))
    .transform((v) => (v === "" ? null : Number(v)))
    .refine(
      (v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1e10 && Math.round(v * 100) === v * 100),
      "Enter an amount in rupees (up to 2 decimals), or leave empty.",
    ),
});

// ---------------------------------------------------------------------------
// Users (admin only)
// ---------------------------------------------------------------------------

/**
 * Every new or reset login starts with this password and must replace it at
 * the first sign-in. Keep in sync with public.portal_default_password()
 * (migration 0016). Not a secret: the admin hands it over with the username.
 */
export const DEFAULT_PASSWORD = "123456";

/** Policy for a password the user chooses (mirrors public.check_portal_password). */
export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(72, "Password must be at most 72 characters.")
  .refine((v) => /[A-Za-z]/.test(v) && /[0-9]/.test(v), "Password must contain both letters and digits.");

export const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password."),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The two new passwords do not match." })
  .refine((v) => v.password !== v.current, { path: ["password"], message: "Choose a password different from the current one." });

const roleValue = enumValue(["admin", "clerk"] as const, "Choose a role.");

export const userCreateSchema = z.object({
  username: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .refine(
      (v) => USERNAME_PATTERN.test(v),
      "3–30 characters, starting with a letter; only letters, digits, dot, underscore or dash.",
    ),
  full_name: required("Full name", 2, 100),
  role: roleValue,
});

export const userUpdateSchema = z.object({
  full_name: required("Full name", 2, 100),
  role: roleValue,
});
