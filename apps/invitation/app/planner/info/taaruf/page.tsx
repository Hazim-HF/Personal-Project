"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, getTaaruf, type Taaruf } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import InfoSwitch from "../InfoSwitch";
import CandidatesTab from "./CandidatesTab";
import NotesTab from "./NotesTab";
import QuestionsTab from "./QuestionsTab";
import SelfPrepTab from "./SelfPrepTab";

const TABS = ["questions", "candidates", "self", "notes"] as const;
type Tab = (typeof TABS)[number];

// The open tab is kept in the URL hash so a refresh stays put. This page only
// renders in the browser (the planner layout waits for the wedding to load).
function tabFromHash(): Tab {
  if (typeof window === "undefined") return "questions";
  const hash = window.location.hash.slice(1);
  return (TABS as readonly string[]).includes(hash) ? (hash as Tab) : "questions";
}

export default function TaarufPage() {
  const { t } = useLang();
  const [data, setData] = useState<Taaruf | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tab, setTabState] = useState<Tab>(tabFromHash);
  const [candidateId, setCandidateId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getTaaruf()
      .then((res) => alive && setData(res))
      .catch((err) => alive && setFailed(err instanceof ApiError ? err.message : ""));
    return () => {
      alive = false;
    };
  }, []);

  // Follow links and back/forward that change only the hash.
  useEffect(() => {
    const onHash = () => setTabState(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const update = useCallback((fn: (d: Taaruf) => Taaruf) => setData((d) => (d ? fn(d) : d)), []);

  function setTab(next: Tab) {
    setTabState(next);
    window.history.replaceState(null, "", `#${next}`);
  }

  const counts: Record<Tab, number | null> = {
    questions: data?.questions.length ?? null,
    candidates: data?.candidates.length ?? null,
    self: null,
    notes: data ? data.notes.filter((n) => n.kind === "NOTE").length : null,
  };

  return (
    <div className="space-y-5">
      <InfoSwitch />

      <div className="min-w-0">
        <h1 className="font-serif text-3xl text-ink-strong">{t("taaruf.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-muted">{t("taaruf.subtitle")}</p>
        <p className="mt-1 text-xs text-ink-muted">🔒 {t("info.private")}</p>
      </div>

      <div
        role="group"
        aria-label={t("taaruf.tabs")}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {TABS.map((key) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-pressed={active}
              className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition ${
                active
                  ? "border-lavender bg-lavender text-white dark:text-paper"
                  : "border-paper-edge bg-paper-light text-ink hover:border-lavender"
              }`}
            >
              {t(`taaruf.tab.${key}`)}
              {counts[key] !== null && <span className={`ml-1.5 text-xs ${active ? "opacity-80" : "text-ink-muted"}`}>{counts[key]}</span>}
            </button>
          );
        })}
      </div>

      {failed !== null && (
        <p className="text-sm text-bad" role="alert">
          {failed || t("common.error")}
        </p>
      )}
      {!data && failed === null && <p className="text-ink-muted">{t("common.loading")}</p>}

      {data && tab === "questions" && (
        <QuestionsTab data={data} update={update} candidateId={candidateId} setCandidateId={setCandidateId} />
      )}
      {data && tab === "candidates" && (
        <CandidatesTab
          data={data}
          update={update}
          onOpenQuestions={(id) => {
            setCandidateId(id);
            setTab("questions");
            window.scrollTo({ top: 0 });
          }}
        />
      )}
      {data && tab === "self" && <SelfPrepTab data={data} update={update} />}
      {data && tab === "notes" && <NotesTab data={data} update={update} />}
    </div>
  );
}
