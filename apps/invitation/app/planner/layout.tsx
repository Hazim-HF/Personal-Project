"use client";

import { useState, type FormEvent, type ReactNode } from "react";

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden>
    {d}
  </svg>
);

const NAV_ICONS: Record<string, ReactNode> = {
  "/planner": icon(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9z" />),
  "/planner/checklist": icon(<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" />),
  "/planner/budget": icon(
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18M16 15h2" />
    </>
  ),
  "/planner/guests": icon(<path d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm13 9v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8" />),
  "/planner/ekad": icon(<path d="M4 5h16v14H4zM4 6l8 6 8-6" />),
  "/planner/info": icon(
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4M9 12h6M9 16h6" />
    </>
  ),
};
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ApiError, createWedding, logout } from "@/lib/api";
import { LangToggle, useLang } from "@/lib/i18n";
import { WeddingProvider, useWedding } from "./WeddingContext";
import { card, input, label, primaryButton } from "./ui";

const TEMPLATE_COUNT = 45;

export default function PlannerLayout({ children }: { children: ReactNode }) {
  return (
    <WeddingProvider>
      <Shell>{children}</Shell>
    </WeddingProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const { wedding, loading, error } = useWedding();
  const pathname = usePathname();
  const router = useRouter();

  const links = [
    { href: "/planner", label: t("nav.overview"), short: t("nav.overviewShort") },
    { href: "/planner/checklist", label: t("nav.checklist"), short: t("nav.checklistShort") },
    { href: "/planner/budget", label: t("nav.budget"), short: t("nav.budget") },
    { href: "/planner/guests", label: t("nav.guests"), short: t("nav.guests") },
    { href: "/planner/ekad", label: t("nav.ekad"), short: t("nav.ekad") },
    { href: "/planner/info", label: t("nav.info"), short: t("nav.info") },
  ];

  async function signOut() {
    await logout().catch(() => {});
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-20 border-b border-paper-edge bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/planner" className="flex items-baseline gap-2">
            <span className="font-script text-3xl leading-none text-plum">{t("app.name")}</span>
            <span className="hidden text-xs text-ink-muted sm:inline">{t("app.tagline")}</span>
          </Link>
          <div className="flex items-center gap-2">
            <LangToggle />
            <button type="button" onClick={signOut} className="rounded-full px-3 py-1.5 text-xs text-ink-muted hover:text-ink-strong">
              {t("common.signOut")}
            </button>
          </div>
        </div>
        {wedding && (
          <nav className="mx-auto hidden max-w-6xl gap-1 px-4 pb-2 sm:px-6 md:flex" aria-label="Planner">
            {links.map((link) => {
              const active = link.href === "/planner" ? pathname === "/planner" : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition ${
                    active ? "bg-lavender text-white dark:text-paper" : "text-ink hover:bg-paper-light"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      <main className={`mx-auto max-w-6xl px-4 pt-6 sm:px-6 ${wedding ? "pb-tabbar" : "pb-10"}`}>
        {loading && <p className="text-ink-muted">{t("common.loading")}</p>}
        {error && <p className="text-bad">{error}</p>}
        {!loading && !error && (wedding ? children : <Onboarding />)}
      </main>

      {/* Phones: app-style tab bar for the planner sections. */}
      {wedding && (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-paper-edge bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
          aria-label="Planner"
        >
          <ul className="grid grid-cols-6">
            {links.map((link) => {
              const active = link.href === "/planner" ? pathname === "/planner" : pathname.startsWith(link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-medium transition ${
                      active ? "text-lavender" : "text-ink-muted hover:text-ink-strong"
                    }`}
                  >
                    {NAV_ICONS[link.href]}
                    <span className="w-full truncate text-center">{link.short}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

function Onboarding() {
  const { t } = useLang();
  const { setWedding } = useWedding();
  const [brideName, setBride] = useState("");
  const [groomName, setGroom] = useState("");
  const [weddingDate, setDate] = useState("");
  const [budget, setBudget] = useState("");
  const [includeTemplates, setInclude] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await createWedding({
        brideName,
        groomName,
        weddingDate: weddingDate || undefined,
        budget: budget ? Number(budget) : undefined,
        includeTemplates,
      });
      setWedding(res.wedding);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-6 text-center">
        <h1 className="font-serif text-4xl text-ink-strong">{t("onboard.title")}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t("onboard.subtitle")}</p>
      </div>
      <form onSubmit={submit} className={`${card} space-y-4`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ob-bride" className={label}>{t("onboard.bride")}</label>
            <input id="ob-bride" required maxLength={60} value={brideName} onChange={(e) => setBride(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="ob-groom" className={label}>{t("onboard.groom")}</label>
            <input id="ob-groom" required maxLength={60} value={groomName} onChange={(e) => setGroom(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="ob-date" className={label}>{t("onboard.date")}</label>
            <input id="ob-date" type="date" value={weddingDate} onChange={(e) => setDate(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="ob-budget" className={label}>{t("onboard.budget")}</label>
            <input id="ob-budget" type="number" min="0" step="100" value={budget} onChange={(e) => setBudget(e.target.value)} className={input} />
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={includeTemplates} onChange={(e) => setInclude(e.target.checked)} className="accent-lavender" />
          {t("onboard.templates", { n: TEMPLATE_COUNT })}
        </label>
        {error && <p className="text-sm text-bad" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? t("common.pleaseWait") : t("onboard.create")}
        </button>
      </form>
    </div>
  );
}
