"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiError, login, register } from "@/lib/api";
import { LangToggle, useLang } from "@/lib/i18n";
import { input, label, primaryButton } from "@/app/planner/ui";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const { t } = useLang();
  const router = useRouter();
  const params = useSearchParams();
  // Only follow same-site paths after signing in.
  const next = params.get("next")?.startsWith("/") && !params.get("next")?.startsWith("//") ? params.get("next")! : "/planner";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") await login(email, password);
      else await register(name, email, password);
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="font-script text-4xl leading-none text-plum">
            {t("app.name")}
          </Link>
          <LangToggle />
        </div>
        <div className="rounded-3xl border border-paper-edge bg-paper-light p-8 shadow-sm">
          <h1 className="font-serif text-3xl text-ink-strong">{mode === "login" ? t("auth.welcome") : t("auth.createTitle")}</h1>
          <p className="mt-1 text-xs text-ink-muted">{t("auth.shared")}</p>

          <div className="my-6 flex rounded-full border border-paper-edge bg-paper p-1 text-sm">
            {(["login", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={`flex-1 rounded-full px-4 py-2 font-medium transition ${
                  mode === m ? "bg-lavender text-white dark:text-paper" : "text-ink hover:text-ink-strong"
                }`}
              >
                {m === "login" ? t("auth.signIn") : t("auth.register")}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label htmlFor="auth-name" className={label}>{t("auth.name")}</label>
                <input id="auth-name" required value={name} onChange={(e) => setName(e.target.value)} className={input} autoComplete="name" />
              </div>
            )}
            <div>
              <label htmlFor="auth-email" className={label}>{t("auth.email")}</label>
              <input id="auth-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete="email" />
            </div>
            <div>
              <label htmlFor="auth-password" className={label}>{t("auth.password")}</label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={input}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
            </div>
            {error && <p className="text-sm text-bad" role="alert">{error}</p>}
            <button type="submit" disabled={busy} className={`${primaryButton} w-full py-3`}>
              {busy ? t("common.pleaseWait") : mode === "login" ? t("auth.signIn") : t("auth.createAccount")}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
