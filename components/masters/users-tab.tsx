"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Copy, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { createUser, resetUserPassword, setUserActive, updateUser } from "@/app/(portal)/masters/actions";
import { formatDate } from "@/lib/format";
import { APP_ROLE_LABELS, optionsFrom } from "@/lib/masters/options";
import { DEFAULT_PASSWORD, userCreateSchema, userUpdateSchema } from "@/lib/masters/schemas";
import { EntityFormDialog, type FieldDef } from "./entity-form-dialog";
import { MasterTable, type Column } from "./master-table";
import type { UserRow } from "./types";

type Credentials = { username: string; title: string };

/**
 * Portal logins (admin only). New and reset logins get the default password
 * (DEFAULT_PASSWORD); the user must choose their own at the next sign-in.
 * There is no email, so the admin hands the username over in person.
 * Usernames cannot be changed later.
 */
export function UsersTab({ users, currentUserId }: { users: UserRow[]; currentUserId: string }) {
  const [editing, setEditing] = useState<UserRow | "new" | null>(null);
  const [resetting, setResetting] = useState<UserRow | null>(null);
  const [credentials, setCredentials] = useState<Credentials | null>(null);

  const rows = useMemo(
    () => [...users].sort((a, b) => (a.role === b.role ? a.username.localeCompare(b.username) : a.role === "admin" ? -1 : 1)),
    [users],
  );
  const row = editing && editing !== "new" ? editing : null;

  const columns: Column<UserRow>[] = [
    {
      header: "Username",
      cell: (r) => (
        <span className="font-mono text-sm">
          {r.username}
          {r.id === currentUserId && <span className="ml-2 font-sans text-xs text-muted-foreground">(you)</span>}
        </span>
      ),
    },
    {
      header: "Full name",
      cell: (r) => (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{r.full_name}</span>
          {r.must_change_password && (
            <Badge variant="outline" title="Still has the default password; will be asked to change it at sign-in">
              Default password
            </Badge>
          )}
        </span>
      ),
    },
    {
      header: "Role",
      cell: (r) => (r.role === "admin" ? <Badge>Admin</Badge> : <Badge variant="secondary">Inward Clerk</Badge>),
    },
    { header: "Added on", cell: (r) => formatDate(r.created_at), className: "hidden md:table-cell" },
  ];

  const roleField: FieldDef = {
    name: "role",
    label: "Role",
    kind: "select",
    required: true,
    options: optionsFrom(APP_ROLE_LABELS),
    description: "Admins have full control: users, approvals, payments, and editing or deleting any bill.",
  };

  const createFields: FieldDef[] = [
    {
      name: "username",
      label: "Username",
      kind: "text",
      required: true,
      placeholder: "e.g. lakshmi",
      description: "Used to sign in. Lower-case letters, digits, dot, underscore or dash. Cannot be changed later.",
      maxLength: 30,
    },
    { name: "full_name", label: "Full name", kind: "text", required: true, maxLength: 100 },
    roleField,
  ];
  const editFields: FieldDef[] = [{ name: "full_name", label: "Full name", kind: "text", required: true, maxLength: 100 }, roleField];

  return (
    <>
      <MasterTable
        noun="user"
        nounPlural="users"
        rows={rows}
        columns={columns}
        searchText={(r) => `${r.username} ${r.full_name} ${APP_ROLE_LABELS[r.role]}`}
        rowLabel={(r) => r.username}
        onAdd={() => setEditing("new")}
        onEdit={(r) => setEditing(r)}
        onToggleActive={(r, active) => setUserActive(r.id, active)}
        lockedReason={(r) => (r.id === currentUserId ? "You cannot deactivate your own login." : null)}
        extraActions={(r) => (
          <Button variant="ghost" size="sm" onClick={() => setResetting(r)} aria-label={`Reset password for ${r.username}`}>
            <KeyRound /> Reset password
          </Button>
        )}
      />

      <EntityFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={row ? `Edit user “${row.username}”` : "Add user"}
        description={
          row
            ? "The username cannot be changed."
            : `Create a login for a member of staff. No email is needed. The password will be ${DEFAULT_PASSWORD}; they choose their own at the first sign-in.`
        }
        fields={row ? editFields : createFields}
        defaultValues={
          row
            ? { full_name: row.full_name, role: row.role }
            : { username: "", full_name: "", role: "clerk" }
        }
        schema={row ? userUpdateSchema : userCreateSchema}
        submitLabel={row ? "Save changes" : "Create login"}
        onSubmit={(values) => (row ? updateUser(row.id, values) : createUser(values))}
        onSaved={(values) => {
          if (!row) {
            setCredentials({
              title: "Login created",
              username: String(values.username).trim().toLowerCase(),
            });
          }
        }}
      />

      <ResetPasswordDialog
        user={resetting}
        isSelf={resetting?.id === currentUserId}
        onClose={() => setResetting(null)}
        onDone={(username) => setCredentials({ title: "Password reset", username })}
      />

      <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </>
  );
}

function CredentialsDialog({ credentials, onClose }: { credentials: Credentials | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = credentials
    ? `Bill Inward Portal\nUsername: ${credentials.username}\nPassword: ${DEFAULT_PASSWORD}\nYou will be asked to choose your own password when you sign in.`
    : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Please select the text and copy it manually.");
    }
  }

  return (
    <Dialog open={credentials !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{credentials?.title}</DialogTitle>
          <DialogDescription>
            Give these details to the user. At the first sign-in they must choose their own password.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border bg-muted/40 p-4 text-sm" data-testid="credentials">
          <dt className="text-muted-foreground">Username</dt>
          <dd className="font-mono font-semibold select-all">{credentials?.username}</dd>
          <dt className="text-muted-foreground">Password</dt>
          <dd className="font-mono font-semibold select-all">{DEFAULT_PASSWORD}</dd>
        </dl>
        <DialogFooter>
          <Button variant="outline" onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({
  user,
  isSelf,
  onClose,
  onDone,
}: {
  user: UserRow | null;
  isSelf: boolean;
  onClose: () => void;
  onDone: (username: string) => void;
}) {
  const [pending, startTransition] = useTransition();

  function reset() {
    if (!user) return;
    startTransition(async () => {
      try {
        const result = await resetUserPassword(user.id);
        if (result.ok) {
          toast.success(result.message);
          onClose();
          if (!isSelf) onDone(user.username);
        } else {
          toast.error(result.error);
        }
      } catch {
        toast.error("Could not reach the server. Please try again.");
      }
    });
  }

  return (
    <AlertDialog open={user !== null} onOpenChange={(o) => !o && !pending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reset the password for “{user?.username}”?</AlertDialogTitle>
          <AlertDialogDescription>
            The password goes back to <span className="font-mono font-semibold text-foreground">{DEFAULT_PASSWORD}</span>.{" "}
            {isSelf
              ? "You will be signed out and must choose a new password when you sign in again."
              : "The user is signed out everywhere and must choose a new password at the next sign-in."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              reset();
            }}
          >
            {pending && <Loader2 className="animate-spin" />} Reset password
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
