import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { MobileNav } from "@/components/app-shell/mobile-nav";
import { NavLinks } from "@/components/app-shell/nav-links";
import { UserMenu } from "@/components/app-shell/user-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { navFor } from "@/lib/nav";

/**
 * Signed-in app frame: branded header + sidebar. The static parts prerender;
 * the user-dependent parts stream in behind <Suspense> (Next 16 Cache
 * Components). getCurrentUser() is deduplicated within a request.
 */
export default function PortalLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/95 px-3 backdrop-blur md:px-5">
        <Suspense fallback={<div className="size-8 md:hidden" />}>
          <MobileMenu />
        </Suspense>
        <Link href="/" className="flex min-w-0 items-center gap-3" aria-label="Bill Inward Portal home">
          <Image
            src="/brand/sricomforts-logo-transparent.png"
            alt="Sri Comforts"
            width={1506}
            height={283}
            priority
            className="h-auto w-[120px] shrink-0 md:w-[140px]"
          />
          <span className="hidden h-8 w-px bg-border sm:block" aria-hidden />
          <span className="hidden min-w-0 truncate text-sm font-semibold text-brand-navy sm:inline md:text-base">
            <span className="hidden lg:inline">Sri Comforts Air Products &amp; Services — </span>
            Bill Inward Portal
          </span>
        </Link>
        <div className="ml-auto">
          <Suspense fallback={<Skeleton className="h-8 w-40" />}>
            <CurrentUserMenu />
          </Suspense>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="hidden w-60 shrink-0 border-r bg-sidebar p-3 md:block">
          <Suspense fallback={<SidebarSkeleton />}>
            <Sidebar />
          </Suspense>
        </aside>
        <main id="main" className="min-w-0 flex-1 p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

async function Sidebar() {
  const user = await getCurrentUser();
  return <NavLinks items={navFor(user.role)} />;
}

async function MobileMenu() {
  const user = await getCurrentUser();
  return <MobileNav items={navFor(user.role)} />;
}

async function CurrentUserMenu() {
  const user = await getCurrentUser();
  return <UserMenu user={user} />;
}

function SidebarSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}
