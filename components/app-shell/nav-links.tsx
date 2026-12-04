"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarCheck,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  Settings2,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { NavItem, NavKey } from "@/lib/nav";
import { cn } from "@/lib/utils";

const ICONS: Record<NavKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  register: ClipboardList,
  new: FilePlus2,
  sites: Building2,
  attendance: CalendarCheck,
  ledger: Wallet,
  masters: Settings2,
};

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  // "/inward" must not light up on "/inward/new".
  if (href === "/inward") return pathname === "/inward" || /^\/inward\/(?!new)/.test(pathname);
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {items.map((item) => {
        const Icon = ICONS[item.key];
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.key}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-brand-navy text-white"
                : "text-foreground/80 hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
