/**
 * Sidebar sections (PRD §6). A section appears only once its page is built
 * (`ready: true`), so the menu never shows links to unfinished screens.
 */
export type NavKey = "dashboard" | "register" | "new" | "sites" | "attendance" | "ledger" | "masters";

export type NavItem = {
  key: NavKey;
  label: string;
  href: string;
  adminOnly?: boolean;
  ready: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "/", ready: true },
  { key: "register", label: "Inward Register", href: "/inward", ready: false },
  { key: "new", label: "+ New Bill Inward", href: "/inward/new", ready: false },
  { key: "sites", label: "Site Tracker", href: "/sites", ready: false },
  { key: "attendance", label: "Labor Attendance", href: "/attendance", ready: false },
  { key: "ledger", label: "Credit Ledger", href: "/ledger", ready: false },
  { key: "masters", label: "Master Data", href: "/masters", adminOnly: true, ready: false },
];

export function navFor(role: "admin" | "clerk"): NavItem[] {
  return NAV_ITEMS.filter((item) => item.ready && (!item.adminOnly || role === "admin"));
}
