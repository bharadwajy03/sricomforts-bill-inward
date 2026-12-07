import type { Metadata } from "next";
import { Suspense } from "react";
import { MastersView } from "@/components/masters/masters-view";
import type { MastersData } from "@/components/masters/types";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Master Data" };

export default function MastersPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-brand-navy">Master Data</h1>
        <p className="text-sm text-muted-foreground">
          Bill types, sites, staff, contractors and drivers used across the portal. Records are never deleted:
          switch off <span className="font-medium">Active</span> to hide them from new bills while keeping old bills intact.
        </p>
      </div>
      <Suspense fallback={<MastersSkeleton />}>
        <MastersData />
      </Suspense>
    </div>
  );
}

async function MastersData() {
  const user = await getCurrentUser();
  const supabase = await createClient();

  const [categories, billTypes, sites, staff, contractors, drivers, users] = await Promise.all([
    supabase.from("bill_categories").select("*"),
    supabase.from("bill_types").select("*"),
    supabase.from("sites").select("*"),
    supabase.from("staff").select("*"),
    supabase.from("contractors").select("*"),
    supabase.from("drivers").select("*"),
    user.role === "admin"
      ? supabase.from("profiles").select("id, username, full_name, role, is_active, created_at, must_change_password")
      : Promise.resolve({ data: null, error: null }),
  ]);

  const failed = [categories, billTypes, sites, staff, contractors, drivers, users].find((r) => r.error);
  if (failed?.error) throw new Error(`Could not load master data: ${failed.error.message}`);

  const data: MastersData = {
    categories: categories.data ?? [],
    billTypes: billTypes.data ?? [],
    sites: sites.data ?? [],
    staff: staff.data ?? [],
    contractors: contractors.data ?? [],
    drivers: drivers.data ?? [],
    users: user.role === "admin" ? (users.data ?? []) : null,
  };

  return <MastersView data={data} currentUserId={user.id} />;
}

function MastersSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-9 w-full max-w-2xl" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
