"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ApiError,
  createGuest,
  deleteGuest,
  getWedding,
  importGuests,
  updateGuest,
  type Guest,
  type RsvpStatus,
  type Side,
} from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { SIDES, cardUrl, waLink } from "@/lib/wedding";
import { useReadyWedding } from "../WeddingContext";
import { card, chip, input, label, primaryButton, secondaryButton } from "../ui";

const STATUSES: RsvpStatus[] = ["PENDING", "ATTENDING", "DECLINED"];

const statusClass: Record<RsvpStatus, string> = {
  PENDING: "bg-warn/10 text-warn",
  ATTENDING: "bg-good/10 text-good",
  DECLINED: "bg-bad/10 text-bad",
};

export default function GuestsPage() {
  const { t } = useLang();
  const { wedding, update, setWedding } = useReadyWedding();
  const [query, setQuery] = useState("");
  const [side, setSide] = useState<Side | "all">("all");
  const [status, setStatus] = useState<RsvpStatus | "all">("all");
  const [panel, setPanel] = useState<"add" | "import" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const published = wedding.card?.status === "PUBLISHED";
  const couple = `${wedding.brideName} & ${wedding.groomName}`;

  const stats = useMemo(() => {
    const sum = (list: Guest[], f: (g: Guest) => number) => list.reduce((s, g) => s + f(g), 0);
    const attending = wedding.guests.filter((g) => g.rsvpStatus === "ATTENDING");
    const pending = wedding.guests.filter((g) => g.rsvpStatus === "PENDING");
    return {
      invitedPax: sum(wedding.guests, (g) => g.pax),
      attendingPax: sum(attending, (g) => g.rsvpPax ?? g.pax),
      declined: wedding.guests.filter((g) => g.rsvpStatus === "DECLINED").length,
      pendingCount: pending.length,
      pendingPax: sum(pending, (g) => g.pax),
    };
  }, [wedding.guests]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return wedding.guests.filter(
      (g) =>
        (side === "all" || g.side === side) &&
        (status === "all" || g.rsvpStatus === status) &&
        (!q || g.name.toLowerCase().includes(q) || (g.phone ?? "").includes(q) || (g.group ?? "").toLowerCase().includes(q))
    );
  }, [wedding.guests, query, side, status]);

  async function changeStatus(guest: Guest, rsvpStatus: RsvpStatus) {
    try {
      const res = await updateGuest(guest.id, { rsvpStatus, rsvpPax: rsvpStatus === "ATTENDING" ? guest.rsvpPax ?? guest.pax : rsvpStatus === "DECLINED" ? 0 : null });
      update((w) => ({ ...w, guests: w.guests.map((g) => (g.id === guest.id ? res.guest : g)) }));
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  async function remove(guest: Guest) {
    if (!window.confirm(`${t("common.confirmDelete")} ${guest.name}`)) return;
    try {
      await deleteGuest(guest.id);
      update((w) => ({ ...w, guests: w.guests.filter((g) => g.id !== guest.id) }));
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  async function copyLink(guest: Guest) {
    if (!wedding.card) return;
    try {
      await navigator.clipboard.writeText(cardUrl(wedding.card.slug, guest.inviteToken));
      setCopiedId(guest.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setMessage(t("common.error"));
    }
  }

  // Copy link / WhatsApp / delete for one guest.
  const actions = (g: Guest) => (
    <>
      {published && wedding.card && (
        <>
          <button type="button" onClick={() => copyLink(g)} className="rounded-full border border-paper-edge px-3 py-1.5 text-xs text-ink hover:border-lavender">
            {copiedId === g.id ? t("common.copied") : t("guests.personalLink")}
          </button>
          <a
            href={waLink(g.phone, t("guests.waMessage", { name: g.name, couple, link: cardUrl(wedding.card.slug, g.inviteToken) }))}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-paper-edge px-3 py-1.5 text-xs text-good hover:border-good"
          >
            {t("guests.whatsapp")}
          </a>
        </>
      )}
      <button
        type="button"
        onClick={() => remove(g)}
        className="rounded-full px-3 py-1.5 text-xs text-ink-muted hover:text-bad"
        aria-label={`${t("common.delete")} ${g.name}`}
      >
        ✕
      </button>
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl text-ink-strong">{t("nav.guests")}</h1>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPanel(panel === "import" ? null : "import")} className={secondaryButton}>
            {t("guests.import")}
          </button>
          <button type="button" onClick={() => setPanel(panel === "add" ? null : "add")} className={primaryButton}>
            + {t("guests.add")}
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat title={t("guests.invited")} value={`${stats.invitedPax} pax`} note={`${wedding.guests.length}`} />
        <Stat title={t("guests.attending")} value={`${stats.attendingPax} pax`} valueClass="text-good" />
        <Stat title={t("guests.pending")} value={String(stats.pendingCount)} valueClass="text-warn" note={`${stats.pendingPax} pax`} />
        <Stat
          title={t("guests.catering")}
          value={`${stats.attendingPax + stats.pendingPax} pax`}
          note={t("guests.cateringHelp", { attending: stats.attendingPax, pending: stats.pendingPax })}
        />
      </div>

      {!published && (
        <p className="rounded-2xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          {t("guests.publishFirst")}{" "}
          <Link href="/planner/ekad" className="font-semibold underline">
            {t("nav.ekad")} →
          </Link>
        </p>
      )}

      {panel === "add" && (
        <AddGuest
          onAdded={(guest) => {
            update((w) => ({ ...w, guests: [...w.guests, guest] }));
          }}
        />
      )}
      {panel === "import" && (
        <ImportGuests
          onImported={async (n) => {
            const res = await getWedding();
            setWedding(res.wedding);
            setMessage(t("guests.importDone", { n }));
            setPanel(null);
          }}
        />
      )}

      <section className={card}>
        <div className="mb-4 flex flex-wrap gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("guests.search")}
            aria-label={t("guests.search")}
            className={`${input} max-w-xs`}
          />
          <select value={side} onChange={(e) => setSide(e.target.value as Side | "all")} aria-label={t("guests.side")} className={`${input} w-auto`}>
            <option value="all">{t("guests.side")}: {t("common.all")}</option>
            {SIDES.map((s) => (
              <option key={s} value={s}>{t(`side.${s}`)}</option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as RsvpStatus | "all")} aria-label="RSVP" className={`${input} w-auto`}>
            <option value="all">RSVP: {t("common.all")}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{t(`rsvp.${s}`)}</option>
            ))}
          </select>
          {message && <span className="self-center text-sm text-ink-muted" role="status">{message}</span>}
        </div>

        {visible.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-muted">{t("guests.none")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">{t("guests.name")}</th>
                  <th className="hidden py-2 pr-3 font-medium sm:table-cell">{t("guests.side")}</th>
                  <th className="hidden py-2 pr-3 text-right font-medium sm:table-cell">{t("guests.pax")}</th>
                  <th className="py-2 pr-3 text-right font-medium sm:text-left">RSVP</th>
                  <th className="hidden py-2 font-medium md:table-cell" />
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-edge">
                {visible.map((g) => (
                  <tr key={g.id} className="align-top">
                    <td className="py-2.5 pr-3">
                      <span className="block font-medium text-ink-strong">{g.name}</span>
                      <span className="text-xs text-ink-muted">
                        {[g.phone, g.group].filter(Boolean).join(" · ")}
                        {g.source === "EKAD" && <span className={`${chip} ml-1 bg-lavender/10 text-lavender`}>{t("guests.fromEkad")}</span>}
                      </span>
                      {g.rsvpNote && <span className="block text-xs italic text-ink-muted">“{g.rsvpNote}”</span>}
                      {/* Phones: side and pax under the name. */}
                      <span className="block text-xs text-ink-muted sm:hidden">
                        {t(`side.${g.side}`)} · {g.rsvpStatus === "ATTENDING" && g.rsvpPax != null ? `${g.rsvpPax}/${g.pax}` : g.pax} pax
                      </span>
                      {/* Phones: the actions sit under the guest instead of their own column. */}
                      <span className="mt-2 flex flex-wrap gap-1.5 md:hidden">{actions(g)}</span>
                    </td>
                    <td className="hidden py-2.5 pr-3 text-ink sm:table-cell">{t(`side.${g.side}`)}</td>
                    <td className="hidden py-2.5 pr-3 text-right tabular-nums sm:table-cell">
                      {g.rsvpStatus === "ATTENDING" && g.rsvpPax != null ? `${g.rsvpPax}/${g.pax}` : g.pax}
                    </td>
                    <td className="py-2.5 pr-3 text-right sm:text-left">
                      <select
                        value={g.rsvpStatus}
                        onChange={(e) => changeStatus(g, e.target.value as RsvpStatus)}
                        aria-label={`RSVP ${g.name}`}
                        className={`${chip} cursor-pointer border-0 py-1 outline-none ${statusClass[g.rsvpStatus]}`}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{t(`rsvp.${s}`)}</option>
                        ))}
                      </select>
                    </td>
                    <td className="hidden py-2.5 text-right md:table-cell">
                      <div className="flex flex-wrap justify-end gap-1.5">{actions(g)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ title, value, note, valueClass = "text-ink-strong" }: { title: string; value: string; note?: string; valueClass?: string }) {
  return (
    <div className={card}>
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{title}</p>
      <p className={`mt-2 text-2xl font-semibold ${valueClass}`}>{value}</p>
      {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
    </div>
  );
}

function AddGuest({ onAdded }: { onAdded: (g: Guest) => void }) {
  const { t } = useLang();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [side, setSide] = useState<Side>("BOTH");
  const [group, setGroup] = useState("");
  const [pax, setPax] = useState("1");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await createGuest({ name, phone: phone || null, side, group: group || null, pax: Number(pax) || 1 });
      onAdded(res.guest);
      setName("");
      setPhone("");
      setPax("1");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  return (
    <form onSubmit={submit} className={`${card} grid gap-3 sm:grid-cols-6 sm:items-end`}>
      <div className="sm:col-span-2">
        <label htmlFor="ag-name" className={label}>{t("guests.name")}</label>
        <input id="ag-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={input} />
      </div>
      <div>
        <label htmlFor="ag-phone" className={label}>{t("guests.phone")}</label>
        <input id="ag-phone" type="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} className={input} />
      </div>
      <div>
        <label htmlFor="ag-side" className={label}>{t("guests.side")}</label>
        <select id="ag-side" value={side} onChange={(e) => setSide(e.target.value as Side)} className={input}>
          {SIDES.map((s) => (
            <option key={s} value={s}>{t(`side.${s}`)}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="ag-group" className={label}>{t("guests.group")}</label>
        <input id="ag-group" maxLength={40} placeholder={t("guests.groupHint")} value={group} onChange={(e) => setGroup(e.target.value)} className={input} />
      </div>
      <div className="flex gap-2">
        <div className="w-20">
          <label htmlFor="ag-pax" className={label}>{t("guests.pax")}</label>
          <input id="ag-pax" type="number" min="1" max="50" value={pax} onChange={(e) => setPax(e.target.value)} className={input} />
        </div>
        <button type="submit" className={`${primaryButton} self-end`}>
          {t("common.add")}
        </button>
      </div>
      {error && <p className="text-sm text-bad sm:col-span-6" role="alert">{error}</p>}
    </form>
  );
}

// "Name, phone, pax" per line; phone and pax are optional.
function parseGuestList(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.split(/[,;\t]/).map((s) => s.trim()))
    .filter((parts) => parts[0])
    .map(([name, phone, pax]) => ({
      name,
      phone: phone && /\d/.test(phone) ? phone : null,
      pax: Number.parseInt(pax ?? "", 10) || 1,
    }));
}

function ImportGuests({ onImported }: { onImported: (n: number) => void }) {
  const { t } = useLang();
  const [text, setText] = useState("");
  const [side, setSide] = useState<Side>("BOTH");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = parseGuestList(text);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!parsed.length) return;
    setBusy(true);
    setError(null);
    try {
      const res = await importGuests(parsed, side);
      onImported(res.imported);
      setText("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${card} space-y-3`}>
      <label htmlFor="ig-text" className={label}>{t("guests.importHelp")}</label>
      <textarea
        id="ig-text"
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"Pak Long Ali, 0123456789, 4\nAina, , 2\nFarah"}
        className={`${input} font-mono`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <select value={side} onChange={(e) => setSide(e.target.value as Side)} aria-label={t("guests.side")} className={`${input} w-auto`}>
          {SIDES.map((s) => (
            <option key={s} value={s}>{t(`side.${s}`)}</option>
          ))}
        </select>
        <button type="submit" disabled={busy || !parsed.length} className={primaryButton}>
          {busy ? t("common.pleaseWait") : `${t("common.add")} ${parsed.length || ""}`}
        </button>
        {error && <span className="text-sm text-bad" role="alert">{error}</span>}
      </div>
    </form>
  );
}
