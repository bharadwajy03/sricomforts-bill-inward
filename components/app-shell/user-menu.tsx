import { LogOut } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/auth/session";

/** Signed-in user's name, role and the Sign out button. */
export function UserMenu({ user }: { user: CurrentUser }) {
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right leading-tight sm:block">
        <p className="text-sm font-medium">{user.fullName}</p>
        <p className="text-xs text-muted-foreground">{user.username}</p>
      </div>
      <Badge variant={user.role === "admin" ? "default" : "secondary"} className="capitalize">
        {user.role}
      </Badge>
      <form action="/logout" method="post">
        <Button type="submit" variant="outline" size="sm">
          <LogOut data-icon="inline-start" />
          Sign out
        </Button>
      </form>
    </div>
  );
}
