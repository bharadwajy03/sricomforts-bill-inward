"use client";

import { useEffect } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown when a portal page fails to load (e.g. the database is unreachable). */
export default function PortalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto max-w-md space-y-3 rounded-lg border bg-card p-6 text-center">
      <h1 className="text-lg font-semibold text-brand-navy">This page could not be loaded</h1>
      <p className="text-sm text-muted-foreground">
        The server or database may be unreachable. Check your connection and try again. If it keeps happening, tell the admin.
      </p>
      <Button onClick={() => retry()}>
        <RotateCw /> Try again
      </Button>
    </div>
  );
}
