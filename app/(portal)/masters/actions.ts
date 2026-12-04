"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser, requireAdmin } from "@/lib/auth/session";
import {
  billTypeSchema,
  categorySchema,
  contractorSchema,
  driverSchema,
  passwordResetSchema,
  siteSchema,
  staffSchema,
  userCreateSchema,
  userUpdateSchema,
} from "@/lib/masters/schemas";
import { createClient } from "@/lib/supabase/server";

/**
 * Master Data writes. Every action re-validates on the server and writes
 * through the signed-in user's own Supabase session, so Row Level Security
 * decides what is allowed (clerks and admins: master data; admins only:
 * users). Nothing is ever deleted — records are deactivated.
 */

export type ActionResult =
  | { ok: true; message: string; id?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const MASTERS = {
  bill_categories: { schema: categorySchema, noun: "Category", duplicate: "A category with this name already exists." },
  bill_types: {
    schema: billTypeSchema,
    noun: "Bill type",
    duplicate: "This category already has a bill type with this name.",
  },
  sites: { schema: siteSchema, noun: "Site", duplicate: "A site with this name already exists." },
  staff: { schema: staffSchema, noun: "Staff member", duplicate: "This employee ID is already in use." },
  contractors: { schema: contractorSchema, noun: "Contractor", duplicate: "A contractor with this name already exists." },
  drivers: { schema: driverSchema, noun: "Driver", duplicate: "This driver already exists." },
} as const;

export type MasterEntity = keyof typeof MASTERS;

type DbError = { code?: string; message: string } | null;

function dbFailure(error: NonNullable<DbError>, duplicate: string): ActionResult {
  switch (error.code) {
    case "23505":
      return { ok: false, error: duplicate };
    case "23514":
      return { ok: false, error: "Some values are not valid. Please check the form." };
    case "23503":
      return { ok: false, error: "A selected option no longer exists. Reload the page and try again." };
    case "42501":
      return { ok: false, error: "You don't have permission to do this." };
    case "P0001":
      return { ok: false, error: error.message };
    default:
      console.error("[masters]", error);
      return { ok: false, error: "Could not save. Please try again." };
  }
}

function invalid(error: z.ZodError): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, error: "Please correct the highlighted fields.", fieldErrors };
}

function isMasterEntity(value: unknown): value is MasterEntity {
  return typeof value === "string" && Object.hasOwn(MASTERS, value);
}

const idSchema = z.uuid();

// ---------------------------------------------------------------------------
// Master data (clerks and admins)
// ---------------------------------------------------------------------------

export async function saveMaster(entity: MasterEntity, id: string | null, values: unknown): Promise<ActionResult> {
  await getCurrentUser();
  if (!isMasterEntity(entity)) return { ok: false, error: "Unknown record type." };
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "Invalid record." };

  const { schema, noun, duplicate } = MASTERS[entity];
  const parsed = (schema as z.ZodType).safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const row = parsed.data as Record<string, unknown>;

  const supabase = await createClient();

  // The attendance tracker relies on the Labor Attendance type's category,
  // site and party settings: keep them as they are.
  if (entity === "bill_types" && id) {
    const { data: current } = await supabase
      .from("bill_types")
      .select("is_attendance, category_id, requires_site, party_kind")
      .eq("id", id)
      .maybeSingle();
    if (current?.is_attendance) {
      row.category_id = current.category_id;
      row.requires_site = current.requires_site;
      row.party_kind = current.party_kind;
    }
  }

  // The entity is checked above; the row shape is guaranteed by its schema.
  const table = supabase.from(entity as "sites");
  const { data, error } = id
    ? await table.update(row as never).eq("id", id).select("id")
    : await table.insert(row as never).select("id");

  if (error) return dbFailure(error, duplicate);
  if (!data?.length) return { ok: false, error: "You don't have permission to do this, or the record no longer exists." };

  refresh();
  return { ok: true, message: id ? `${noun} updated.` : `${noun} added.`, id: data[0].id };
}

export async function setMasterActive(entity: MasterEntity, id: string, active: boolean): Promise<ActionResult> {
  await getCurrentUser();
  if (!isMasterEntity(entity) || !idSchema.safeParse(id).success || typeof active !== "boolean") {
    return { ok: false, error: "Invalid request." };
  }
  const supabase = await createClient();

  if (entity === "bill_types" && !active) {
    const { data } = await supabase.from("bill_types").select("is_attendance").eq("id", id).maybeSingle();
    if (data?.is_attendance) {
      return { ok: false, error: "The Labor Attendance bill type is used by the attendance tracker and cannot be deactivated." };
    }
  }

  const { data, error } = await supabase
    .from(entity as "sites")
    .update({ is_active: active })
    .eq("id", id)
    .select("id");
  if (error) return dbFailure(error, MASTERS[entity].duplicate);
  if (!data?.length) return { ok: false, error: "You don't have permission to do this, or the record no longer exists." };

  refresh();
  return { ok: true, message: `${MASTERS[entity].noun} ${active ? "activated" : "deactivated"}.` };
}

// ---------------------------------------------------------------------------
// Users (admins only) — see migration 0009_admin_user_functions
// ---------------------------------------------------------------------------

const USER_DUPLICATE = "This username is already taken.";

export async function createUser(values: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = userCreateSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const { username, full_name, role, password } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_create_user", {
    p_username: username,
    p_full_name: full_name,
    p_role: role,
    p_password: password,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: USER_DUPLICATE, fieldErrors: { username: USER_DUPLICATE } };
    return dbFailure(error, USER_DUPLICATE);
  }
  refresh();
  return { ok: true, message: `Login "${username}" created.` };
}

export async function updateUser(id: string, values: unknown): Promise<ActionResult> {
  await requireAdmin();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid user." };
  const parsed = userUpdateSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update(parsed.data).eq("id", id).select("id");
  if (error) return dbFailure(error, USER_DUPLICATE);
  if (!data?.length) return { ok: false, error: "User not found." };
  refresh();
  return { ok: true, message: "User updated." };
}

export async function setUserActive(id: string, active: boolean): Promise<ActionResult> {
  const me = await requireAdmin();
  if (!idSchema.safeParse(id).success || typeof active !== "boolean") return { ok: false, error: "Invalid request." };
  if (id === me.id && !active) return { ok: false, error: "You cannot deactivate your own login." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update({ is_active: active }).eq("id", id).select("id");
  if (error) return dbFailure(error, USER_DUPLICATE);
  if (!data?.length) return { ok: false, error: "User not found." };
  refresh();
  return { ok: true, message: active ? "User activated." : "User deactivated and signed out." };
}

export async function resetUserPassword(id: string, values: unknown): Promise<ActionResult> {
  await requireAdmin();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid user." };
  const parsed = passwordResetSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_password", { p_user_id: id, p_password: parsed.data.password });
  if (error) return dbFailure(error, USER_DUPLICATE);
  return { ok: true, message: "Password changed. The user has been signed out everywhere." };
}
