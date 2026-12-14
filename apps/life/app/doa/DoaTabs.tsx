"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Doa | Hajat switch at the top of both pages.
export default function DoaTabs({ doaCount, hajatCount }: { doaCount: number; hajatCount: number }) {
  const pathname = usePathname();
  const tabs = [
    { href: "/doa", label: "Doa", count: doaCount },
    { href: "/doa/hajat", label: "Hajat", count: hajatCount },
  ];
  return (
    <nav aria-label="Doa or hajat" className="mb-6 inline-flex rounded-full border border-white/10 bg-white/5 p-1">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-5 py-2 text-sm font-medium transition ${
              active ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"
            }`}
          >
            {t.label}
            <span className="ml-1.5 opacity-60">{t.count}</span>
          </Link>
        );
      })}
    </nav>
  );
}
