"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ApiError,
  claimGift,
  submitRsvp,
  submitWish,
  type EkadContent,
  type EkadEvent,
  type Gift,
  type PublicCard,
  type Theme,
  type Wish,
} from "@/lib/api";
import { LangToggle, useLang } from "@/lib/i18n";
import { countdownTarget, downloadText, eventIcs, formatDate, formatTime, waLink } from "@/lib/wedding";

export type EkadData = {
  slug: string;
  theme: Theme;
  content: EkadContent;
  couple: PublicCard["couple"];
  wishes: Wish[];
  gifts: Gift[];
  guest: PublicCard["guest"];
  rsvpOpen: boolean;
};

// The e-kad as guests see it. "preview" renders the same card inside the
// editor with every form disabled, so nothing is sent while designing.
export default function EkadView({
  data,
  mode,
  token,
}: {
  data: EkadData;
  mode: "public" | "preview";
  token?: string;
}) {
  const { t, lang } = useLang();
  const { content, couple, theme } = data;
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const preview = mode === "preview";

  const mainEvent = content.events.find((e) => e.date) ?? null;
  const mainDate = mainEvent?.date ?? couple.weddingDate;

  function openCard() {
    setOpen(true);
    if (audioRef.current && content.musicUrl && !preview) {
      audioRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  }

  function toggleMusic() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) audio.play().then(() => setPlaying(true)).catch(() => {});
    else {
      audio.pause();
      setPlaying(false);
    }
  }

  const names = (
    <>
      <span className="block">{couple.brideName}</span>
      <span className="my-1 block font-serif text-[0.55em] italic text-[var(--k-gold)]">&amp;</span>
      <span className="block">{couple.groomName}</span>
    </>
  );

  return (
    <div
      className={`ekad relative w-full overflow-hidden ${preview ? "h-full overflow-y-auto" : "min-h-screen"}`}
      data-ekad={theme}
    >
      {/* Cover */}
      <div
        className={`ekad-cover z-30 flex flex-col items-center justify-center bg-[var(--k-bg)] px-8 text-center ${
          preview ? "absolute inset-0" : "fixed inset-0"
        }`}
        data-open={open}
        aria-hidden={open}
      >
        <Decor theme={theme} />
        <div className="relative z-10 flex flex-col items-center">
          <p className="text-xs uppercase tracking-[0.35em] text-[var(--k-muted)]">{content.title || t("card.walimah")}</p>
          <h1 className="ekad-float mt-6 font-script text-6xl leading-tight text-[var(--k-strong)]">{names}</h1>
          {mainDate && (
            <p className="mt-6 font-serif text-lg tracking-[0.2em] text-[var(--k-ink)]">
              {formatDate(mainDate, lang, { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, " · ")}
            </p>
          )}
          {data.guest && (
            <p className="mt-6 text-sm text-[var(--k-muted)]">{t("card.hello", { name: data.guest.name })}</p>
          )}
          <button
            type="button"
            onClick={openCard}
            className="mt-10 rounded-full bg-[var(--k-accent)] px-8 py-3 text-sm font-semibold tracking-wide text-[var(--k-accent-ink)] shadow-lg transition hover:scale-[1.03]"
          >
            ✉ {t("card.open")}
          </button>
        </div>
      </div>

      {/* Card body */}
      <div className="relative mx-auto max-w-[460px] px-5 pb-20 pt-10">
        <Decor theme={theme} />
        {preview && (
          <p className="relative z-10 mb-4 rounded-full bg-[var(--k-soft)] px-3 py-1 text-center text-xs text-[var(--k-muted)]">
            {t("card.previewNote")}
          </p>
        )}

        <Section className="text-center">
          {/^bismillah/i.test(content.opening) ? (
            <p className="font-arabic text-3xl leading-relaxed text-[var(--k-accent)]" lang="ar" dir="rtl">
              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
            </p>
          ) : (
            content.opening && <p className="font-serif text-xl italic text-[var(--k-accent)]">{content.opening}</p>
          )}
          <p className="mt-6 text-xs uppercase tracking-[0.35em] text-[var(--k-muted)]">{content.title || t("card.walimah")}</p>
          {content.hosts && (
            <p className="mt-6 whitespace-pre-line font-serif text-lg font-medium text-[var(--k-strong)]">{content.hosts}</p>
          )}
          {content.invitationText && (
            <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[var(--k-ink)]">{content.invitationText}</p>
          )}
          <h2 className="mt-8 font-script text-5xl leading-tight text-[var(--k-strong)]">{names}</h2>

          {mainDate && <DateBlock date={mainDate} />}
        </Section>

        {content.events.length > 0 && (
          <Section>
            <div className="space-y-4">
              {content.events.map((event) => (
                <EventCard key={event.id} event={event} title={`${couple.brideName} & ${couple.groomName}`} />
              ))}
            </div>
            {content.dressCode && (
              <p className="mt-4 text-center text-sm text-[var(--k-muted)]">
                {t("card.dressCode")}: <span className="text-[var(--k-strong)]">{content.dressCode}</span>
              </p>
            )}
          </Section>
        )}

        <Countdown target={countdownTarget(content, couple.weddingDate)} />

        {content.closing && (
          <Section className="text-center">
            <p className="whitespace-pre-line font-serif text-lg italic leading-8 text-[var(--k-ink)]">{content.closing}</p>
          </Section>
        )}

        {content.rsvp.enabled && <RsvpSection data={data} preview={preview} token={token} />}
        {content.wishesEnabled && <WishesSection data={data} preview={preview} />}
        {content.salamKaut.enabled && <SalamKaut salam={content.salamKaut} />}
        {content.giftsEnabled && data.gifts.length > 0 && <GiftsSection data={data} preview={preview} />}

        {content.contacts.length > 0 && (
          <Section title={t("card.contactTitle")}>
            <ul className="space-y-2">
              {content.contacts.map((c, i) => (
                <li key={i} className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--k-soft)] px-4 py-3">
                  <span>
                    <span className="block font-medium text-[var(--k-strong)]">{c.name}</span>
                    {c.role && <span className="text-xs text-[var(--k-muted)]">{c.role}</span>}
                  </span>
                  {c.phone && (
                    <span className="flex gap-2">
                      <a href={`tel:${c.phone}`} className={pillClass}>
                        {t("card.call")}
                      </a>
                      <a href={waLink(c.phone, "")} target="_blank" rel="noopener noreferrer" className={pillClass}>
                        WhatsApp
                      </a>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}

        <footer className="relative z-10 mt-10 flex flex-col items-center gap-3 text-xs text-[var(--k-muted)]">
          <LangToggle />
          <span>{t("card.madeWith")}</span>
        </footer>
      </div>

      {content.musicUrl && (
        <>
          <audio ref={audioRef} src={preview ? undefined : content.musicUrl} loop preload="none" />
          {open && !preview && (
            <button
              type="button"
              onClick={toggleMusic}
              aria-pressed={playing}
              aria-label={t("card.music")}
              className="fixed bottom-5 left-5 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--k-edge)] bg-[var(--k-card)] text-lg text-[var(--k-accent)] shadow-xl"
            >
              {playing ? "❚❚" : "♪"}
            </button>
          )}
        </>
      )}
    </div>
  );
}

const pillClass =
  "rounded-full border border-[var(--k-edge)] bg-[var(--k-card)] px-3 py-1.5 text-xs font-medium text-[var(--k-accent)] transition hover:border-[var(--k-accent)]";
const inputClass =
  "w-full rounded-xl border border-[var(--k-edge)] bg-[var(--k-card)] px-3 py-2.5 text-sm text-[var(--k-strong)] outline-none placeholder:text-[var(--k-muted)] focus:border-[var(--k-accent)] disabled:opacity-60";
const buttonClass =
  "w-full rounded-full bg-[var(--k-accent)] px-6 py-3 text-sm font-semibold text-[var(--k-accent-ink)] transition hover:opacity-90 disabled:opacity-50";

function Section({ title, className = "", children }: { title?: string; className?: string; children: ReactNode }) {
  return (
    <section
      className={`ekad-rise relative z-10 mt-6 rounded-[2rem] border border-[var(--k-edge)] bg-[var(--k-card)] px-6 py-8 shadow-sm ${className}`}
    >
      {title && (
        <h3 className="mb-5 text-center font-serif text-2xl font-medium text-[var(--k-strong)]">
          {title}
          <span className="mx-auto mt-2 block h-px w-12 bg-[var(--k-gold)]" />
        </h3>
      )}
      {children}
    </section>
  );
}

// Per-theme ornaments; purely decorative.
function Decor({ theme }: { theme: Theme }) {
  if (theme === "emerald") {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-3 rounded-[2.2rem] border border-[var(--k-gold)] opacity-60">
        <div className="absolute inset-1.5 rounded-[2rem] border border-[var(--k-gold)] opacity-50" />
      </div>
    );
  }
  if (theme === "ivory") {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-6 flex justify-center opacity-70">
        <span className="h-px w-24 bg-[var(--k-gold)]" />
      </div>
    );
  }
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -left-8 -top-8 h-32 w-32 rounded-full bg-purple-300/50 blur-2xl" />
      <div className="absolute left-10 top-10 h-16 w-16 rounded-full bg-fuchsia-200/60 blur-xl" />
      <div className="absolute -right-8 top-4 h-36 w-36 rounded-full bg-violet-300/50 blur-2xl" />
      <div className="absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-purple-300/40 blur-2xl" />
      <div className="absolute -bottom-8 -right-6 h-28 w-28 rounded-full bg-lime-200/30 blur-2xl" />
    </div>
  );
}

function DateBlock({ date }: { date: string }) {
  const { lang } = useLang();
  const weekday = formatDate(date, lang, { weekday: "long", day: undefined, month: undefined, year: undefined });
  const day = formatDate(date, lang, { day: "numeric", month: undefined, year: undefined });
  const month = formatDate(date, lang, { month: "long", day: undefined, year: undefined });
  const year = formatDate(date, lang, { year: "numeric", day: undefined, month: undefined });
  return (
    <div className="mt-8 flex items-center justify-center gap-4 text-[var(--k-ink)]">
      <div className="w-24 text-right">
        <span className="mb-2 block h-px bg-[var(--k-gold)]" />
        <span className="text-xs uppercase tracking-[0.2em]">{weekday}</span>
      </div>
      <div className="text-center">
        <span className="block font-serif text-6xl font-light leading-none text-[var(--k-accent)]">{day}</span>
        <span className="mt-1 block text-xs uppercase tracking-[0.25em]">{month}</span>
      </div>
      <div className="w-24 text-left">
        <span className="mb-2 block h-px bg-[var(--k-gold)]" />
        <span className="text-xs uppercase tracking-[0.2em]">{year}</span>
      </div>
    </div>
  );
}

function EventCard({ event, title }: { event: EkadEvent; title: string }) {
  const { t, lang } = useLang();
  const ics = eventIcs(event, title);
  const time = [formatTime(event.startTime, lang), formatTime(event.endTime, lang)].filter(Boolean).join(" – ");
  return (
    <div className="rounded-2xl bg-[var(--k-soft)] p-5 text-center">
      {event.name && <p className="font-serif text-xl font-medium text-[var(--k-strong)]">{event.name}</p>}
      <dl className="mt-3 space-y-1.5 text-sm">
        {event.date && (
          <div>
            <dt className="sr-only">{t("card.date")}</dt>
            <dd>{formatDate(event.date, lang, { weekday: "long" })}</dd>
          </div>
        )}
        {time && (
          <div>
            <dt className="sr-only">{t("card.time")}</dt>
            <dd>{time}</dd>
          </div>
        )}
        {(event.venue || event.address) && (
          <div className="pt-1">
            <dt className="sr-only">{t("card.venue")}</dt>
            <dd>
              {event.venue && <span className="block font-medium text-[var(--k-strong)]">{event.venue}</span>}
              {event.address && <span className="block whitespace-pre-line text-[var(--k-muted)]">{event.address}</span>}
            </dd>
          </div>
        )}
      </dl>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {event.mapsUrl && (
          <a href={event.mapsUrl} target="_blank" rel="noopener noreferrer" className={pillClass}>
            📍 {t("card.maps")}
          </a>
        )}
        {event.wazeUrl && (
          <a href={event.wazeUrl} target="_blank" rel="noopener noreferrer" className={pillClass}>
            🚗 {t("card.waze")}
          </a>
        )}
        {ics && (
          <button type="button" onClick={() => downloadText(`${event.name || "majlis"}.ics`, ics)} className={pillClass}>
            🗓 {t("card.calendar")}
          </button>
        )}
      </div>
    </div>
  );
}

function Countdown({ target }: { target: Date | null }) {
  const { t } = useLang();
  const [now, setNow] = useState<number | null>(null);

  // Starts after mount (the server can't know the visitor's clock), then ticks every second.
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  if (!target || now === null) return null;
  const diff = target.getTime() - now;
  if (diff <= 0) return null;

  const units = [
    { label: t("card.days"), value: Math.floor(diff / 86400000) },
    { label: t("card.hours"), value: Math.floor((diff / 3600000) % 24) },
    { label: t("card.mins"), value: Math.floor((diff / 60000) % 60) },
    { label: t("card.secs"), value: Math.floor((diff / 1000) % 60) },
  ];

  return (
    <Section title={t("card.countdown")}>
      <div className="grid grid-cols-4 gap-2 text-center" role="timer" aria-live="off">
        {units.map((u) => (
          <div key={u.label} className="rounded-2xl bg-[var(--k-soft)] py-3">
            <span className="block font-serif text-3xl tabular-nums text-[var(--k-accent)]">{u.value}</span>
            <span className="text-[11px] uppercase tracking-[0.15em] text-[var(--k-muted)]">{u.label}</span>
          </div>
        ))}
      </div>
    </Section>
  );
}

// Hidden field bots tend to fill in; the API quietly drops those submissions.
function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      type="text"
      name="website"
      tabIndex={-1}
      autoComplete="off"
      aria-hidden="true"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="absolute -left-[9999px] h-0 w-0 opacity-0"
    />
  );
}

function RsvpSection({ data, preview, token }: { data: EkadData; preview: boolean; token?: string }) {
  const { t, lang } = useLang();
  const maxPax = data.content.rsvp.maxPax || 5;
  const [status, setStatus] = useState<"ATTENDING" | "DECLINED">(
    data.guest?.rsvpStatus === "DECLINED" ? "DECLINED" : "ATTENDING"
  );
  const [name, setName] = useState(data.guest?.name ?? "");
  const [phone, setPhone] = useState("");
  const [pax, setPax] = useState(Math.min(data.guest?.rsvpPax || data.guest?.pax || 1, maxPax));
  const [note, setNote] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ name: string; status: "ATTENDING" | "DECLINED" } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (preview) return;
    setBusy(true);
    setError(null);
    try {
      const res = await submitRsvp(data.slug, {
        token,
        name,
        phone: phone || undefined,
        status,
        pax: status === "ATTENDING" ? pax : undefined,
        note: note || undefined,
        website,
      });
      setDone({ name: res.name || name, status });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={t("card.rsvpTitle")}>
      {data.content.rsvp.deadline && (
        <p className="-mt-2 mb-4 text-center text-sm text-[var(--k-muted)]">
          {t("card.rsvpBy", { date: formatDate(data.content.rsvp.deadline, lang) })}
        </p>
      )}
      {!data.rsvpOpen && !preview ? (
        <p className="text-center text-sm">{t("card.rsvpClosed")}</p>
      ) : done ? (
        <p className="rounded-2xl bg-[var(--k-soft)] p-4 text-center text-sm" role="status">
          {done.status === "ATTENDING" ? t("card.thanksYes", { name: done.name }) : t("card.thanksNo", { name: done.name })}
        </p>
      ) : (
        <form onSubmit={submit} className="relative space-y-3">
          {data.guest && data.guest.rsvpStatus !== "PENDING" && (
            <p className="text-center text-xs text-[var(--k-muted)]">
              {t("card.replied", { status: t(`rsvp.${data.guest.rsvpStatus}`) })}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("card.rsvpTitle")}>
            {(["ATTENDING", "DECLINED"] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={status === s}
                onClick={() => setStatus(s)}
                className={`rounded-full border px-4 py-2.5 text-sm font-medium transition ${
                  status === s
                    ? "border-[var(--k-accent)] bg-[var(--k-accent)] text-[var(--k-accent-ink)]"
                    : "border-[var(--k-edge)] text-[var(--k-ink)]"
                }`}
              >
                {s === "ATTENDING" ? t("card.attending") : t("card.declined")}
              </button>
            ))}
          </div>
          {!data.guest && (
            <>
              <label className="block text-xs text-[var(--k-muted)]">
                {t("card.yourName")}
                <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={`${inputClass} mt-1`} disabled={preview} />
              </label>
              <label className="block text-xs text-[var(--k-muted)]">
                {t("card.yourPhone")}
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} className={`${inputClass} mt-1`} disabled={preview} />
              </label>
            </>
          )}
          {status === "ATTENDING" && (
            <label className="block text-xs text-[var(--k-muted)]">
              {t("card.pax")}
              <select value={pax} onChange={(e) => setPax(Number(e.target.value))} className={`${inputClass} mt-1`} disabled={preview}>
                {Array.from({ length: maxPax }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block text-xs text-[var(--k-muted)]">
            {t("card.note")}
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={`${inputClass} mt-1`} disabled={preview} />
          </label>
          <Honeypot value={website} onChange={setWebsite} />
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          <button type="submit" disabled={busy || preview} className={buttonClass}>
            {busy ? t("common.pleaseWait") : t("card.send")}
          </button>
        </form>
      )}
    </Section>
  );
}

function WishesSection({ data, preview }: { data: EkadData; preview: boolean }) {
  const { t, lang } = useLang();
  // Wishes sent from this page, shown on top of the ones the card loaded with.
  const [sent, setSent] = useState<Wish[]>([]);
  const wishes = [...sent, ...data.wishes];
  const [name, setName] = useState(data.guest?.name ?? "");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (preview) return;
    setBusy(true);
    setError(null);
    try {
      const res = await submitWish(data.slug, { name, message, website });
      if (res.wish) setSent((w) => [res.wish, ...w]);
      setMessage("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={t("card.wishesTitle")}>
      <form onSubmit={submit} className="relative space-y-3">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder={t("card.yourName")}
          aria-label={t("card.yourName")}
          className={inputClass}
          disabled={preview}
        />
        <textarea
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder={t("card.wishPlaceholder")}
          aria-label={t("card.wishPlaceholder")}
          className={inputClass}
          disabled={preview}
        />
        <Honeypot value={website} onChange={setWebsite} />
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <button type="submit" disabled={busy || preview} className={buttonClass}>
          {busy ? t("common.pleaseWait") : t("card.sendWish")}
        </button>
      </form>
      <ul className="mt-6 max-h-96 space-y-3 overflow-y-auto pr-1">
        {wishes.length === 0 && <li className="text-center text-sm text-[var(--k-muted)]">{t("card.noWishes")}</li>}
        {wishes.map((w) => (
          <li key={w.id} className="rounded-2xl bg-[var(--k-soft)] px-4 py-3">
            <p className="whitespace-pre-line text-sm leading-6">{w.message}</p>
            <p className="mt-1.5 text-xs text-[var(--k-muted)]">
              {w.guestName} · {formatDate(w.createdAt, lang, { month: "short" })}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function SalamKaut({ salam }: { salam: EkadContent["salamKaut"] }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(salam.accountNumber.replace(/[\s-]/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Section title={t("card.salamTitle")} className="text-center">
      <p className="-mt-2 mb-4 text-sm text-[var(--k-muted)]">{t("card.salamHelp")}</p>
      {salam.qrImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- couple-provided external QR image
        <img src={salam.qrImageUrl} alt="DuitNow QR" className="mx-auto mb-4 h-48 w-48 rounded-2xl bg-white object-contain p-2" />
      )}
      {salam.bankName && <p className="font-medium text-[var(--k-strong)]">{salam.bankName}</p>}
      {salam.accountName && <p className="text-sm">{salam.accountName}</p>}
      {salam.accountNumber && (
        <>
          <p className="mt-2 font-mono text-lg tracking-wider text-[var(--k-strong)]">{salam.accountNumber}</p>
          <button type="button" onClick={copy} className={`${pillClass} mt-3`} aria-live="polite">
            {copied ? t("common.copied") : t("card.copyAccount")}
          </button>
        </>
      )}
    </Section>
  );
}

function GiftsSection({ data, preview }: { data: EkadData; preview: boolean }) {
  const { t } = useLang();
  const [claimed, setClaimed] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(data.gifts.map((g) => [g.id, !!(g.claimed || g.claimedBy)]))
  );
  const [claiming, setClaiming] = useState<string | null>(null);
  const [name, setName] = useState(data.guest?.name ?? "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function claim(e: FormEvent, giftId: string) {
    e.preventDefault();
    if (preview) return;
    setMessage(null);
    try {
      await claimGift(data.slug, giftId, name);
      setClaimed((c) => ({ ...c, [giftId]: true }));
      setClaiming(null);
      setMessage({ ok: true, text: t("card.claimThanks") });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setClaimed((c) => ({ ...c, [giftId]: true }));
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : t("common.error") });
    }
  }

  return (
    <Section title={t("card.giftsTitle")}>
      <ul className="space-y-2">
        {data.gifts.map((g) => (
          <li key={g.id} className="rounded-2xl bg-[var(--k-soft)] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className={claimed[g.id] ? "text-[var(--k-muted)] line-through" : "text-[var(--k-strong)]"}>
                {g.link ? (
                  <a href={g.link} target="_blank" rel="noopener noreferrer" className="underline decoration-[var(--k-gold)] underline-offset-4">
                    {g.name}
                  </a>
                ) : (
                  g.name
                )}
                {g.note && <span className="block text-xs text-[var(--k-muted)]">{g.note}</span>}
              </span>
              {claimed[g.id] ? (
                <span className="shrink-0 text-xs text-[var(--k-muted)]">{t("card.claimed")}</span>
              ) : (
                <button type="button" onClick={() => setClaiming(claiming === g.id ? null : g.id)} className={`${pillClass} shrink-0`} disabled={preview}>
                  {t("card.claim")}
                </button>
              )}
            </div>
            {claiming === g.id && (
              <form onSubmit={(e) => claim(e, g.id)} className="mt-3 flex gap-2">
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  placeholder={t("card.claimName")}
                  aria-label={t("card.claimName")}
                  className={inputClass}
                />
                <button type="submit" className={`${pillClass} shrink-0`}>
                  {t("card.send")}
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {message && (
        <p className={`mt-3 text-center text-sm ${message.ok ? "" : "text-red-600"}`} role="status">
          {message.text}
        </p>
      )}
    </Section>
  );
}
