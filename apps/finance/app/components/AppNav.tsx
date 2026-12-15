"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { logout } from "@/lib/api";
import { clearPreferences, loadPreferences, setHours, usePreferences } from "@/lib/preferences";

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden>
    {d}
  </svg>
);

type NavLink = { href: string; label: string; short: string; icon: ReactNode };

const DASHBOARD: NavLink = {
  href: "/dashboard",
  label: "Dashboard",
  short: "Home",
  icon: icon(<path d="M3 13h8V3H3v10zm10 8h8V11h-8v10zM3 21h8v-6H3v6zm10-18v6h8V3h-8z" />),
};
const MONTHLY: NavLink = {
  href: "/monthly",
  label: "Monthly",
  short: "Monthly",
  icon: icon(
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18M8 14h3v3H8z" />
    </>
  ),
};
const TRANSACTIONS: NavLink = {
  href: "/transactions",
  label: "Transactions",
  short: "Activity",
  icon: icon(<path d="M7 7h13M7 7l3-3M7 7l3 3M17 17H4m13 0l-3-3m3 3l-3 3" />),
};
const PLAN: NavLink = {
  href: "/plan",
  label: "Plan",
  short: "Plan",
  icon: icon(<path d="M5 21V4m0 0h11l-2 4 2 4H5" />),
};
const REPORTS: NavLink = {
  href: "/reports",
  label: "Reports",
  short: "Reports",
  icon: icon(<path d="M4 20V10m6 10V4m6 16v-7m4 7H3" />),
};
const MORE: NavLink = {
  href: "/more",
  label: "More",
  short: "More",
  icon: icon(
    <>
      <circle cx="5" cy="12" r="1.3" />
      <circle cx="12" cy="12" r="1.3" />
      <circle cx="19" cy="12" r="1.3" />
    </>
  ),
};

// Desktop has room for Reports; phones keep five thumb-sized tabs and reach
// everything else (Accounts, Budgets, Reports, Paper Trading, tools) from More.
const DESKTOP_LINKS = [DASHBOARD, MONTHLY, TRANSACTIONS, PLAN, REPORTS, MORE];
const PHONE_LINKS = [DASHBOARD, MONTHLY, TRANSACTIONS, PLAN, MORE];

// Pages listed on the More page, so its tab stays lit on them.
const MORE_PAGES = [
  "/more",
  "/accounts",
  "/budgets",
  "/paper-trading",
  "/health",
  "/tools",
  "/tax",
  "/hours",
  "/owed",
  "/albums",
  "/items",
  "/commitments",
  "/categories",
];

export default function AppNav() {
  const pathname = usePathname();
  const router = useRouter();
  const under = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const isActive = (href: string, phone = false) =>
    href === "/more" ? MORE_PAGES.some(under) || (phone && under("/reports")) : under(href);

  // Pay rates and the hours switch, read once and shared by every page.
  const { hours, payRates } = usePreferences();
  useEffect(() => {
    loadPreferences();
  }, []);

  async function handleLogout() {
    await logout();
    clearPreferences();
    router.push("/login");
  }

  return (
    <>
      <header className="flex items-center justify-between gap-4 rounded-full border border-white/10 bg-white/5 px-5 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3">
          <a
            href="https://portfolio.hazimfitri.com"
            className="text-lg font-semibold tracking-wide text-white transition hover:text-cyan-300"
          >
            Hazim<span className="text-fuchsia-400">.</span>
          </a>
          <div className="h-6 w-px bg-white/15" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-wide text-white">Finance Tracker</p>
            <p className="hidden truncate text-xs text-slate-400 sm:block">Personal wealth, simplified</p>
          </div>
        </div>

        {/* Desktop: links in the header. Phones use the tab bar below. */}
        <nav className="hidden items-center gap-1 text-sm text-slate-300 md:flex" aria-label="Main">
          {DESKTOP_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={`whitespace-nowrap rounded-full px-4 py-2 font-medium transition ${
                isActive(link.href) ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {/* Only there once a pay rate is set on the Work hours page. */}
          {payRates.length > 0 && (
            <button
              onClick={() => setHours(!hours)}
              aria-pressed={hours}
              aria-label="Show amounts in hours of work"
              title={hours ? "Show amounts in RM" : "Show amounts in hours of work"}
              className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                hours ? "border-cyan-400 bg-cyan-400 text-slate-950" : "border-white/10 text-slate-200 hover:bg-white/10"
              }`}
            >
              {icon(
                <>
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </>
              )}
            </button>
          )}
          <button
            onClick={handleLogout}
            className="whitespace-nowrap rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* Phones: app-style tab bar, always within thumb reach. */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-slate-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
        aria-label="Main"
      >
        <ul className="grid grid-cols-5">
          {PHONE_LINKS.map((link) => {
            const active = isActive(link.href, true);
            return (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-medium transition ${
                    active ? "text-cyan-300" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {link.icon}
                  <span className="truncate">{link.short}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
