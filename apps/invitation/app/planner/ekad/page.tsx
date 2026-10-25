"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ApiError,
  createGift,
  deleteGift,
  deleteWish,
  setWishHidden,
  unclaimGift,
  updateCard,
  type Card,
  type EkadContent,
  type EkadEvent,
  type Theme,
} from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { THEMES, cardUrl, formatDate, toDateInput, waLink } from "@/lib/wedding";
import EkadView from "@/app/components/EkadView";
import { useReadyWedding } from "../WeddingContext";
import { card, chip, input, label, primaryButton, secondaryButton } from "../ui";

const SWATCH: Record<Theme, string> = {
  lavender: "linear-gradient(135deg,#efedf2 0%,#d9c9ef 60%,#7a5aa5 100%)",
  emerald: "linear-gradient(135deg,#f2f0e8 0%,#0f5c4a 70%,#b8913f 100%)",
  ivory: "linear-gradient(135deg,#fffdf8 0%,#e8dfd2 60%,#8a6d4b 100%)",
};

const newEvent = (): EkadEvent => ({
  id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()),
  name: "",
  date: "",
  startTime: "",
  endTime: "",
  venue: "",
  address: "",
  mapsUrl: "",
  wazeUrl: "",
});

export default function EkadEditorPage() {
  const { t } = useLang();
  const { wedding, update } = useReadyWedding();
  const saved = wedding.card as Card;
  const [theme, setTheme] = useState<Theme>(saved.theme);
  const [content, setContent] = useState<EkadContent>(saved.content);
  const [slug, setSlug] = useState(saved.slug);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);

  const dirty = theme !== saved.theme || JSON.stringify(content) !== JSON.stringify(saved.content);
  const published = saved.status === "PUBLISHED";
  const link = cardUrl(saved.slug);

  const set = <K extends keyof EkadContent>(key: K, value: EkadContent[K]) => setContent((c) => ({ ...c, [key]: value }));

  async function save(extra: Partial<{ status: Card["status"]; slug: string }> = {}) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await updateCard({ theme, content, ...extra });
      update((w) => ({ ...w, card: res.card }));
      setContent(res.card.content);
      setSlug(res.card.slug);
      setMessage({ ok: true, text: t("common.saved") });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : t("common.error") });
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const previewData = useMemo(
    () => ({
      slug: saved.slug,
      theme,
      content,
      couple: { brideName: wedding.brideName, groomName: wedding.groomName, weddingDate: wedding.weddingDate },
      wishes: wedding.wishes.filter((w) => !w.hidden),
      gifts: wedding.gifts.map((g) => ({ ...g, claimed: !!g.claimedBy })),
      guest: null,
      rsvpOpen: true,
    }),
    [saved.slug, theme, content, wedding]
  );

  return (
    <div className="space-y-5">
      {/* Status bar */}
      <section className={`${card} flex flex-wrap items-center justify-between gap-4`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-serif text-3xl text-ink-strong">{t("nav.ekad")}</h1>
            <span className={`${chip} ${published ? "bg-good/10 text-good" : "bg-warn/10 text-warn"}`}>
              {published ? t("overview.ekadLive") : t("overview.ekadDraft")}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">{published ? t("ekad.liveNote") : t("ekad.draftNote")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dirty && <span className="text-xs text-warn">{t("ekad.unsaved")}</span>}
          {message && (
            <span className={`text-xs ${message.ok ? "text-good" : "text-bad"}`} role="status">
              {message.text}
            </span>
          )}
          <button type="button" disabled={busy || !dirty} onClick={() => save()} className={secondaryButton}>
            {busy ? t("common.saving") : t("common.save")}
          </button>
          <button type="button" disabled={busy} onClick={() => save({ status: published ? "DRAFT" : "PUBLISHED" })} className={primaryButton}>
            {published ? t("ekad.unpublish") : t("ekad.publish")}
          </button>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5">
          {/* Link */}
          <Panel title={t("ekad.link")}>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                save({ slug });
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="text-sm text-ink-muted">{typeof window !== "undefined" ? window.location.host : ""}/k/</span>
              <input
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                aria-label={t("ekad.link")}
                maxLength={40}
                className={`${input} w-48`}
              />
              {slug !== saved.slug && (
                <button type="submit" className={secondaryButton}>
                  {t("common.save")}
                </button>
              )}
            </form>
            <p className="mt-1 text-xs text-ink-muted">{t("ekad.slugHelp")}</p>
            {published && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={copyLink} className={secondaryButton}>
                  {copied ? t("common.copied") : t("common.copy")}
                </button>
                <a href={link} target="_blank" rel="noopener noreferrer" className={secondaryButton}>
                  {t("overview.openEkad")} ↗
                </a>
                <a
                  href={waLink("", t("ekad.waShare", { couple: `${wedding.brideName} & ${wedding.groomName}`, link }))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={secondaryButton}
                >
                  {t("ekad.shareWa")}
                </a>
              </div>
            )}
          </Panel>

          {/* Theme */}
          <Panel title={t("ekad.theme")}>
            <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label={t("ekad.theme")}>
              {THEMES.map((th) => (
                <button
                  key={th}
                  type="button"
                  role="radio"
                  aria-checked={theme === th}
                  onClick={() => setTheme(th)}
                  className={`rounded-2xl border-2 p-2 text-left transition ${theme === th ? "border-lavender" : "border-transparent hover:border-paper-edge"}`}
                >
                  <span className="block h-16 rounded-xl" style={{ background: SWATCH[th] }} />
                  <span className="mt-1.5 block text-xs font-medium text-ink-strong">{t(`ekad.theme.${th}`)}</span>
                </button>
              ))}
            </div>
          </Panel>

          {/* Text */}
          <Panel title={t("ekad.details")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="f-title" label={t("ekad.f.title")}>
                <input id="f-title" maxLength={80} value={content.title} onChange={(e) => set("title", e.target.value)} className={input} />
              </Field>
              <Field id="f-opening" label={t("ekad.f.opening")}>
                <input id="f-opening" maxLength={120} value={content.opening} onChange={(e) => set("opening", e.target.value)} className={input} />
              </Field>
              <Field id="f-hosts" label={t("ekad.f.hosts")} wide>
                <textarea id="f-hosts" rows={2} maxLength={300} value={content.hosts} onChange={(e) => set("hosts", e.target.value)} className={input} />
              </Field>
              <Field id="f-invite" label={t("ekad.f.invitationText")} wide>
                <textarea id="f-invite" rows={4} maxLength={1500} value={content.invitationText} onChange={(e) => set("invitationText", e.target.value)} className={input} />
              </Field>
              <Field id="f-closing" label={t("ekad.f.closing")} wide>
                <textarea id="f-closing" rows={2} maxLength={600} value={content.closing} onChange={(e) => set("closing", e.target.value)} className={input} />
              </Field>
              <Field id="f-dress" label={t("ekad.f.dressCode")}>
                <input id="f-dress" maxLength={120} value={content.dressCode} onChange={(e) => set("dressCode", e.target.value)} className={input} />
              </Field>
              <Field id="f-music" label={t("ekad.f.music")}>
                <input id="f-music" type="url" maxLength={500} placeholder="https://…/lagu.mp3" value={content.musicUrl} onChange={(e) => set("musicUrl", e.target.value)} className={input} />
              </Field>
            </div>
          </Panel>

          {/* Events */}
          <Panel title={t("ekad.events")}>
            <div className="space-y-4">
              {content.events.map((ev, i) => {
                const patch = (p: Partial<EkadEvent>) => set("events", content.events.map((x, j) => (j === i ? { ...x, ...p } : x)));
                return (
                  <div key={ev.id} className="rounded-2xl border border-paper-edge p-4">
                    <div className="grid gap-3 sm:grid-cols-6">
                      <Field id={`ev-name-${i}`} label={t("ekad.f.eventName")} className="sm:col-span-3">
                        <input id={`ev-name-${i}`} maxLength={80} value={ev.name} onChange={(e) => patch({ name: e.target.value })} className={input} />
                      </Field>
                      <Field id={`ev-date-${i}`} label={t("ekad.f.date")} className="sm:col-span-3">
                        <input id={`ev-date-${i}`} type="date" value={ev.date} onChange={(e) => patch({ date: e.target.value })} className={input} />
                      </Field>
                      <Field id={`ev-start-${i}`} label={t("ekad.f.start")} className="sm:col-span-3">
                        <input id={`ev-start-${i}`} type="time" value={ev.startTime} onChange={(e) => patch({ startTime: e.target.value })} className={input} />
                      </Field>
                      <Field id={`ev-end-${i}`} label={t("ekad.f.end")} className="sm:col-span-3">
                        <input id={`ev-end-${i}`} type="time" value={ev.endTime} onChange={(e) => patch({ endTime: e.target.value })} className={input} />
                      </Field>
                      <Field id={`ev-venue-${i}`} label={t("ekad.f.venue")} className="sm:col-span-6">
                        <input id={`ev-venue-${i}`} maxLength={120} value={ev.venue} onChange={(e) => patch({ venue: e.target.value })} className={input} />
                      </Field>
                      <Field id={`ev-addr-${i}`} label={t("ekad.f.address")} className="sm:col-span-6">
                        <textarea id={`ev-addr-${i}`} rows={2} maxLength={300} value={ev.address} onChange={(e) => patch({ address: e.target.value })} className={input} />
                      </Field>
                      <Field id={`ev-maps-${i}`} label={t("ekad.f.maps")} className="sm:col-span-3">
                        <input id={`ev-maps-${i}`} type="url" maxLength={500} placeholder="https://maps.app.goo.gl/…" value={ev.mapsUrl} onChange={(e) => patch({ mapsUrl: e.target.value })} className={input} />
                      </Field>
                      <Field id={`ev-waze-${i}`} label={t("ekad.f.waze")} className="sm:col-span-3">
                        <input id={`ev-waze-${i}`} type="url" maxLength={500} placeholder="https://waze.com/ul/…" value={ev.wazeUrl} onChange={(e) => patch({ wazeUrl: e.target.value })} className={input} />
                      </Field>
                    </div>
                    <button
                      type="button"
                      onClick={() => set("events", content.events.filter((_, j) => j !== i))}
                      className="mt-2 py-1.5 text-xs text-ink-muted hover:text-bad"
                    >
                      {t("common.delete")}
                    </button>
                  </div>
                );
              })}
              {content.events.length < 6 && (
                <button
                  type="button"
                  onClick={() => set("events", [...content.events, { ...newEvent(), date: toDateInput(wedding.weddingDate) }])}
                  className={secondaryButton}
                >
                  + {t("ekad.addEvent")}
                </button>
              )}
            </div>
          </Panel>

          {/* Contacts */}
          <Panel title={t("ekad.contacts")}>
            <div className="space-y-3">
              {content.contacts.map((c, i) => {
                const patch = (p: Partial<EkadContent["contacts"][number]>) =>
                  set("contacts", content.contacts.map((x, j) => (j === i ? { ...x, ...p } : x)));
                return (
                  <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                    <Field id={`c-name-${i}`} label={t("ekad.f.contactName")}>
                      <input id={`c-name-${i}`} maxLength={60} value={c.name} onChange={(e) => patch({ name: e.target.value })} className={input} />
                    </Field>
                    <Field id={`c-phone-${i}`} label={t("ekad.f.contactPhone")}>
                      <input id={`c-phone-${i}`} type="tel" maxLength={20} value={c.phone} onChange={(e) => patch({ phone: e.target.value })} className={input} />
                    </Field>
                    <Field id={`c-role-${i}`} label={t("ekad.f.contactRole")}>
                      <input id={`c-role-${i}`} maxLength={40} value={c.role} onChange={(e) => patch({ role: e.target.value })} className={input} />
                    </Field>
                    <button
                      type="button"
                      onClick={() => set("contacts", content.contacts.filter((_, j) => j !== i))}
                      className="self-end px-2 py-2 text-xs text-ink-muted hover:text-bad"
                      aria-label={`${t("common.delete")} ${c.name}`}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
              {content.contacts.length < 6 && (
                <button type="button" onClick={() => set("contacts", [...content.contacts, { name: "", phone: "", role: "" }])} className={secondaryButton}>
                  + {t("ekad.addContact")}
                </button>
              )}
            </div>
          </Panel>

          {/* RSVP */}
          <Panel title={t("ekad.rsvp")}>
            <Toggle checked={content.rsvp.enabled} onChange={(v) => set("rsvp", { ...content.rsvp, enabled: v })} label={t("ekad.f.rsvpEnabled")} />
            {content.rsvp.enabled && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field id="r-deadline" label={t("ekad.f.rsvpDeadline")}>
                  <input id="r-deadline" type="date" value={content.rsvp.deadline} onChange={(e) => set("rsvp", { ...content.rsvp, deadline: e.target.value })} className={input} />
                </Field>
                <Field id="r-max" label={t("ekad.f.maxPax")}>
                  <input
                    id="r-max"
                    type="number"
                    min="1"
                    max="20"
                    value={content.rsvp.maxPax}
                    onChange={(e) => set("rsvp", { ...content.rsvp, maxPax: Math.min(Math.max(Number(e.target.value) || 1, 1), 20) })}
                    className={input}
                  />
                </Field>
              </div>
            )}
          </Panel>

          {/* Wishes */}
          <Panel title={t("ekad.wishes")}>
            <Toggle checked={content.wishesEnabled} onChange={(v) => set("wishesEnabled", v)} label={t("ekad.f.wishesEnabled")} />
            <WishesManager />
          </Panel>

          {/* Salam kaut */}
          <Panel title={t("ekad.salam")}>
            <Toggle checked={content.salamKaut.enabled} onChange={(v) => set("salamKaut", { ...content.salamKaut, enabled: v })} label={t("ekad.f.salamEnabled")} />
            {content.salamKaut.enabled && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field id="s-bank" label={t("ekad.f.bank")}>
                  <input id="s-bank" maxLength={60} value={content.salamKaut.bankName} onChange={(e) => set("salamKaut", { ...content.salamKaut, bankName: e.target.value })} className={input} />
                </Field>
                <Field id="s-name" label={t("ekad.f.accountName")}>
                  <input id="s-name" maxLength={80} value={content.salamKaut.accountName} onChange={(e) => set("salamKaut", { ...content.salamKaut, accountName: e.target.value })} className={input} />
                </Field>
                <Field id="s-acc" label={t("ekad.f.accountNumber")}>
                  <input id="s-acc" inputMode="numeric" maxLength={30} value={content.salamKaut.accountNumber} onChange={(e) => set("salamKaut", { ...content.salamKaut, accountNumber: e.target.value })} className={input} />
                </Field>
                <Field id="s-qr" label={t("ekad.f.qr")}>
                  <input id="s-qr" type="url" maxLength={500} value={content.salamKaut.qrImageUrl} onChange={(e) => set("salamKaut", { ...content.salamKaut, qrImageUrl: e.target.value })} className={input} />
                </Field>
              </div>
            )}
          </Panel>

          {/* Gifts */}
          <Panel title={t("ekad.gifts")}>
            <Toggle checked={content.giftsEnabled} onChange={(v) => set("giftsEnabled", v)} label={t("ekad.f.giftsEnabled")} />
            {content.giftsEnabled && <GiftsManager />}
          </Panel>
        </div>

        {/* Live preview */}
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink-strong">{t("ekad.preview")}</h2>
            <button type="button" onClick={() => setPreviewKey((k) => k + 1)} className="py-1.5 text-xs text-lavender hover:underline">
              ↺ {t("card.open")}
            </button>
          </div>
          <div className="relative mx-auto h-[720px] max-w-[400px] overflow-hidden rounded-[2.5rem] border-[6px] border-ink-strong/80 shadow-2xl">
            <EkadView key={previewKey} mode="preview" data={previewData} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={card}>
      <h2 className="mb-3 font-semibold text-ink-strong">{title}</h2>
      {children}
    </section>
  );
}

function Field({ id, label: text, wide, className = "", children }: { id: string; label: string; wide?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={`${wide ? "sm:col-span-2" : ""} ${className}`}>
      <label htmlFor={id} className={label}>{text}</label>
      {children}
    </div>
  );
}

// A switch whose visible text is its label; clicking the text toggles it too.
function Toggle({ checked, onChange, label: text }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-3 text-left text-sm text-ink"
    >
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? "bg-lavender" : "bg-paper-edge"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${checked ? "left-5" : "left-0.5"}`} />
      </span>
      {text}
    </button>
  );
}

function WishesManager() {
  const { t, lang } = useLang();
  const { wedding, update } = useReadyWedding();
  if (wedding.wishes.length === 0) return null;

  async function toggle(id: string, hidden: boolean) {
    await setWishHidden(id, hidden);
    update((w) => ({ ...w, wishes: w.wishes.map((x) => (x.id === id ? { ...x, hidden } : x)) }));
  }

  async function remove(id: string) {
    if (!window.confirm(t("common.confirmDelete"))) return;
    await deleteWish(id);
    update((w) => ({ ...w, wishes: w.wishes.filter((x) => x.id !== id) }));
  }

  return (
    <div className="mt-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("ekad.manageWishes", { n: wedding.wishes.length })}</h3>
      <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
        {wedding.wishes.map((w) => (
          <li key={w.id} className={`rounded-2xl border border-paper-edge px-3 py-2 ${w.hidden ? "opacity-60" : ""}`}>
            <p className="whitespace-pre-line text-sm text-ink-strong">{w.message}</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span>
                {w.guestName} · {formatDate(w.createdAt, lang, { month: "short" })}
                {w.hidden && ` · ${t("ekad.hidden")}`}
              </span>
              <span className="flex gap-3">
                <button type="button" onClick={() => toggle(w.id, !w.hidden)} className="py-1.5 hover:text-ink-strong">
                  {w.hidden ? t("ekad.show") : t("ekad.hide")}
                </button>
                <button type="button" onClick={() => remove(w.id)} className="py-1.5 hover:text-bad">
                  {t("common.delete")}
                </button>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GiftsManager() {
  const { t } = useLang();
  const { wedding, update } = useReadyWedding();
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await createGift({ name, link: link || undefined });
      update((w) => ({ ...w, gifts: [...w.gifts, res.gift] }));
      setName("");
      setLink("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  async function release(id: string) {
    await unclaimGift(id);
    update((w) => ({ ...w, gifts: w.gifts.map((g) => (g.id === id ? { ...g, claimedBy: null } : g)) }));
  }

  async function remove(id: string) {
    await deleteGift(id);
    update((w) => ({ ...w, gifts: w.gifts.filter((g) => g.id !== id) }));
  }

  return (
    <div className="mt-4 space-y-3">
      <ul className="space-y-2">
        {wedding.gifts.map((g) => (
          <li key={g.id} className="flex items-center justify-between gap-3 rounded-2xl border border-paper-edge px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="block truncate text-ink-strong">{g.name}</span>
              {g.claimedBy && <span className="text-xs text-good">{t("ekad.claimedBy", { name: g.claimedBy })}</span>}
            </span>
            <span className="flex shrink-0 gap-3 text-xs text-ink-muted">
              {g.claimedBy && (
                <button type="button" onClick={() => release(g.id)} className="py-1.5 hover:text-ink-strong">
                  {t("ekad.release")}
                </button>
              )}
              <button type="button" onClick={() => remove(g.id)} className="py-1.5 hover:text-bad">
                {t("common.delete")}
              </button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field id="g-name" label={t("ekad.f.giftName")}>
          <input id="g-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={input} />
        </Field>
        <Field id="g-link" label={t("ekad.f.giftLink")}>
          <input id="g-link" type="url" maxLength={500} value={link} onChange={(e) => setLink(e.target.value)} className={input} />
        </Field>
        <button type="submit" className={secondaryButton}>
          {t("common.add")}
        </button>
      </form>
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
    </div>
  );
}
