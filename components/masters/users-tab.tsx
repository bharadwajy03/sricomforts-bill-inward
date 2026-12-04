"use client";

import { useMemo, useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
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
import { generatePassword, passwordResetSchema, userCreateSchema, userUpdateSchema } from "@/lib/masters/schemas";
import { EntityFormDialog, type FieldDef } from "./entity-form-dialog";
import { MasterTable, type Column } from "./master-table";
import type { UserRow } from "./types";

type Credentials = { username: string; password: string; title: string };

/**
 * Portal logins (admin only). Accounts are created and passwords reset here;
 * there is no email, so the admin hands the username and password over in
 * person. Usernames cannot be changed later.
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
    { header: "Full name", cell: (r) => <span className="font-medium">{r.full_name}</span> },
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
    description: "Admins also manage users, approve bills and settle payments.",
  };
  const passwordField: FieldDef = {
    name: "password",
    label: "Password",
    kind: "password",
    required: true,
    description: "At least 10 characters with letters and digits. You will see it once more after saving.",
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
    passwordField,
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
        description={row ? "The username cannot be changed." : "Create a login for a member of staff. No email is needed."}
        fields={row ? editFields : createFields}
        defaultValues={
          row
            ? { full_name: row.full_name, role: row.role }
            : { username: "", full_name: "", role: "clerk", password: generatePassword() }
        }
        schema={row ? userUpdateSchema : userCreateSchema}
        submitLabel={row ? "Save changes" : "Create login"}
        onSubmit={(values) => (row ? updateUser(row.id, values) : createUser(values))}
        onSaved={(values) => {
          if (!row) {
            setCredentials({
              title: "Login created",
              username: String(values.username).trim().toLowerCase(),
              password: String(values.password),
            });
          }
        }}
      />

      <EntityFormDialog
        open={resetting !== null}
        onOpenChange={(o) => !o && setResetting(null)}
        title={`Reset password for “${resetting?.username ?? ""}”`}
        description={
          resetting?.id === currentUserId
            ? "You will be signed out and need to sign in again with the new password."
            : "The user is signed out everywhere and must use the new password."
        }
        fields={[passwordField]}
        defaultValues={{ password: generatePassword() }}
        schema={passwordResetSchema}
        submitLabel="Set new password"
        onSubmit={(values) => resetUserPassword(resetting!.id, values)}
        onSaved={(values) =>
          setCredentials({ title: "Password changed", username: resetting!.username, password: String(values.password) })
        }
      />

      <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </>
  );
}

function CredentialsDialog({ credentials, onClose }: { credentials: Credentials | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = credentials ? `Bill Inward Portal\nUsername: ${credentials.username}\nPassword: ${credentials.password}` : "";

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
            Give these details to the user in person. The password is not shown again.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border bg-muted/40 p-4 text-sm" data-testid="credentials">
          <dt className="text-muted-foreground">Username</dt>
          <dd className="font-mono font-semibold select-all">{credentials?.username}</dd>
          <dt className="text-muted-foreground">Password</dt>
          <dd className="font-mono font-semibold select-all">{credentials?.password}</dd>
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
