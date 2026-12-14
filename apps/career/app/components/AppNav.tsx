"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { logout } from "@/lib/api";

const NAV_LINKS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/companies", label: "Companies" },
  { href: "/perks", label: "Perks" },
  { href: "/agencies", label: "Agencies" },
  { href: "/job-sites", label: "Job sites" },
  { href: "/one-to-one", label: "1:1" },
  { href: "/tips", label: "Tips" },
];

export default function AppNav() {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await logout().catch(() => {});
    router.push("/login");
  }

  return (
    // Phones: brand + sign out on one row, the links as a scrollable row
    // beneath. From lg up it is a single pill.
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-3xl border border-white/10 bg-white/5 px-5 py-3 backdrop-blur-md lg:flex-nowrap lg:rounded-full">
      <div className="order-1 flex min-w-0 items-center gap-3">
        <a
          href="https://portfolio.hazimfitri.com"
          className="text-lg font-semibold tracking-wide text-white transition hover:text-emerald-300"
        >
          Hazim<span className="text-fuchsia-400">.</span>
        </a>
        <div className="h-6 w-px bg-white/15" />
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-wide text-white">Career</p>
          <p className="hidden text-xs text-slate-400 sm:block">Job hunt, sorted</p>
        </div>
      </div>

      <nav
        className="order-3 -mx-1 flex w-full items-center gap-1 overflow-x-auto px-1 text-sm text-slate-300 lg:order-2 lg:w-auto"
        aria-label="Main"
      >
        {NAV_LINKS.map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`flex-none whitespace-nowrap rounded-full px-4 py-2 text-center font-medium transition ${
                active ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <button
        onClick={handleLogout}
        className="order-2 shrink-0 whitespace-nowrap rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10 lg:order-3"
      >
        Sign Out
      </button>
    </header>
  );
}
