"use client";

import { useState, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cleanUpUnusedAttachments } from "@/app/(portal)/maintenance-actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatKB, formatNumber } from "@/lib/format";

/** Admin dashboard notice: files from abandoned entries, with a one-click clean-up. */
export function UnusedFilesNotice({ count, sizeKb }: { count: number; sizeKb: number }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const what = `${formatNumber(count)} unused attachment ${count === 1 ? "file" : "files"} (${formatKB(sizeKb)})`;

  function run() {
    startTransition(async () => {
      try {
        const result = await cleanUpUnusedAttachments();
        if (result.ok) toast.success(result.message);
        else toast.error(result.error);
      } catch {
        toast.error("Could not reach the server. Please try again.");
      }
      setOpen(false);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed bg-card px-4 py-2.5 text-sm" role="status" data-testid="unused-files">
      <p className="mr-auto text-muted-foreground">
        <span className="font-medium text-foreground">{what}</span> left by entries that were never saved. No bill uses them.
      </p>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Trash2 /> Clean up
      </Button>
      <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {what}?</AlertDialogTitle>
            <AlertDialogDescription>
              These files are not attached to any bill and are more than a day old. Deleting them frees storage space. Bills and their
              attachments are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                run();
              }}
            >
              {pending && <Loader2 className="animate-spin" />} Delete unused files
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
