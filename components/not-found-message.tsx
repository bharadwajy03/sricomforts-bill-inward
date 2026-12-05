import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shared "not found" message (a missing bill, an old link, a mistyped address). */
export function NotFoundMessage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <FileQuestion className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="text-xl font-semibold text-brand-navy">Page not found</h1>
      <p className="text-sm text-muted-foreground">
        This page or bill does not exist. It may have been deleted, or the link is incomplete.
      </p>
      <div className="flex gap-2">
        <Button asChild>
          <Link href="/inward">Inward Register</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
