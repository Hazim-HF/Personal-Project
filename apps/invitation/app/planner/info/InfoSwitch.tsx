"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang } from "@/lib/i18n";

// Switches between the private marriage notes and the taaruf notebook.
export default function InfoSwitch() {
  const { t } = useLang();
  const pathname = usePathname();
  const links = [
    { href: "/planner/info", label: t("infoTabs.notes") },
    { href: "/planner/info/taaruf", label: t("infoTabs.taaruf") },
  ];

  return (
    <nav aria-label={t("infoTabs.label")} className="inline-flex rounded-full border border-paper-edge bg-paper-light p-1">
      {links.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              active ? "bg-lavender text-white dark:text-paper" : "text-ink hover:text-ink-strong"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
