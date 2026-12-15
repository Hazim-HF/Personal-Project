import Link from "next/link";
import type { ReactNode } from "react";
import AppNav from "@/app/components/AppNav";
import BackupButton from "./BackupButton";

// Everything that isn't a main tab, as a grid of shortcuts.

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7" aria-hidden>
    {d}
  </svg>
);

const SECTIONS: { title: string; items: { href: string; label: string; hint: string; icon: ReactNode }[] }[] = [
  {
    title: "Everyday",
    items: [
      {
        href: "/accounts",
        label: "Accounts",
        hint: "Balances and cards",
        icon: icon(
          <>
            <rect x="3" y="6" width="18" height="13" rx="2.5" />
            <path d="M3 10h18M16 14.5h2" />
          </>
        ),
      },
      {
        href: "/budgets",
        label: "Budgets",
        hint: "Limits and templates",
        icon: icon(
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3v9l6.4 6.4" />
          </>
        ),
      },
      { href: "/reports", label: "Reports", hint: "Week to year", icon: icon(<path d="M4 20V10m6 10V4m6 16v-7m4 7H3" />) },
      {
        href: "/transactions/new",
        label: "Add transaction",
        hint: "Cash or anything missing",
        icon: icon(
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v8M8 12h8" />
          </>
        ),
      },
      {
        href: "/plan",
        label: "Bills & subscriptions",
        hint: "What's due this month",
        icon: icon(
          <>
            <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
            <path d="M9 8h6M9 12h6" />
          </>
        ),
      },
      {
        href: "/plan?tab=save",
        label: "Savings goals",
        hint: "Targets and progress",
        icon: icon(<path d="M5 21V4m0 0h11l-2 4 2 4H5" />),
      },
      {
        href: "/plan?tab=owe",
        label: "Who owes who",
        hint: "Cards and money lent",
        icon: icon(
          <>
            <circle cx="9" cy="8" r="3" />
            <circle cx="17" cy="9" r="2.5" />
            <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c3 0 6 2 6 5.5" />
          </>
        ),
      },
      {
        href: "/commitments",
        label: "Planned & owing",
        hint: "Instalments, loans, what's due",
        icon: icon(
          <>
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M16 3v4M8 3v4M3 10h18M8.5 15.5l2.5 2.5 4.5-5" />
          </>
        ),
      },
      {
        href: "/owed",
        label: "Split & claims",
        hint: "Money coming back to you",
        icon: icon(
          <>
            <path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" />
          </>
        ),
      },
      {
        href: "/albums",
        label: "Albums",
        hint: "Trips and events",
        icon: icon(
          <>
            <rect x="3" y="7" width="18" height="13" rx="2.5" />
            <path d="M6 4h12M7 17l4-4.5 3 3 2-2 3 3.5" />
          </>
        ),
      },
      {
        href: "/monthly",
        label: "Monthly",
        hint: "One month at a glance",
        icon: icon(
          <>
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M16 3v4M8 3v4M3 10h18" />
          </>
        ),
      },
    ],
  },
  {
    title: "Tools",
    items: [
      {
        href: "/hours",
        label: "Work hours",
        hint: "Prices in hours of your life",
        icon: icon(
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5.2l3.4 2" />
          </>
        ),
      },
      {
        href: "/items",
        label: "Things you own",
        hint: "What they cost per day",
        icon: icon(
          <>
            <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
            <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
          </>
        ),
      },
      {
        href: "/categories",
        label: "Categories",
        hint: "Add your own",
        icon: icon(
          <>
            <path d="M3 12V4h8l10 10-8 8z" />
            <path d="M7.5 8.5h0" />
          </>
        ),
      },
      {
        href: "/health",
        label: "Health score",
        hint: "How your money is doing",
        icon: icon(<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" />),
      },
      {
        href: "/tax",
        label: "Tax",
        hint: "Reliefs, refund and MyTax figures",
        icon: icon(
          <>
            <path d="M6 3h9l3 3v15l-3-1.5L12 21l-3-1.5L6 21V3z" />
            <path d="M9 14l6-6M9.5 8.5h0M14.5 13.5h0" />
          </>
        ),
      },
      {
        href: "/tools/loan",
        label: "Loan calculator",
        hint: "Flat or reducing rate",
        icon: icon(
          <>
            <rect x="5" y="3" width="14" height="18" rx="2" />
            <path d="M8 7h8M8 11h2M12 11h0M16 11h0M8 15h2M12 15h0M16 15h0M8 18h2M12 18h0M16 18h0" />
          </>
        ),
      },
      {
        href: "/dashboard",
        label: "Net worth",
        hint: "Trends on the dashboard",
        icon: icon(<path d="M3 17l6-6 4 4 8-8m0 0h-5m5 0v5" />),
      },
      {
        href: "/paper-trading",
        label: "Paper trading",
        hint: "Practise without real money",
        icon: icon(
          <>
            <path d="M4 19h16M7 16V9M12 16V5M17 16v-4" />
          </>
        ),
      },
    ],
  },
];

export default function MorePage() {
  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />

        <h1 className="mt-8 text-3xl font-semibold">More</h1>

        {SECTIONS.map((section) => (
          <section key={section.title} className="mt-8" aria-labelledby={`more-${section.title}`}>
            <h2 id={`more-${section.title}`} className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              {section.title}
            </h2>
            <ul className="mt-4 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
              {section.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="group flex flex-col items-center gap-2 rounded-2xl text-center outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                  >
                    <span className="flex h-16 w-16 items-center justify-center rounded-[1.25rem] border border-white/10 bg-white/5 text-slate-200 transition group-hover:bg-white/10 group-hover:text-white sm:h-20 sm:w-20">
                      {item.icon}
                    </span>
                    <span className="text-sm font-medium leading-tight text-slate-100">{item.label}</span>
                    <span className="hidden text-xs text-slate-500 sm:block">{item.hint}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="mt-10 border-t border-white/10 pt-6" aria-labelledby="more-backup">
          <h2 id="more-backup" className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Your data
          </h2>
          <BackupButton />
        </section>
      </div>
    </main>
  );
}
