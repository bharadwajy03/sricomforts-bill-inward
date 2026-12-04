import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";

// Dashboard. KPI cards, charts and the site summary arrive in Phase 11
// (PLAN.md); until then this greets the signed-in user.
export default function DashboardPage() {
  return (
    <div className="space-y-2">
      <Suspense fallback={<Skeleton className="h-8 w-64" />}>
        <Greeting />
      </Suspense>
    </div>
  );
}

async function Greeting() {
  const user = await getCurrentUser();
  return (
    <>
      <h1 className="text-2xl font-semibold text-brand-navy">Welcome, {user.fullName}</h1>
      <p className="text-muted-foreground">
        Today is {formatDate(new Date())}. You are signed in as{" "}
        {user.role === "admin" ? "an admin" : "an inward clerk"}.
      </p>
    </>
  );
}
