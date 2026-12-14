"use client";

import { useState, type FormEvent } from "react";
import type { Doa, DoaKind } from "@/lib/api";
import type { Life } from "@/app/components/useLife";
import { Field, Sheet, SheetActions, inputClass, textareaClass } from "@/app/components/ui";
import { DOA_CATEGORIES } from "@/lib/life";

// Add or edit a doa (Arabic, rumi, maksud, rujukan) or a hajat.
export default function DoaSheet({
  life,
  doa,
  kind,
  onClose,
}: {
  life: Life;
  doa: Doa | null;
  kind: DoaKind;
  onClose: () => void;
}) {
  const isHajat = kind === "HAJAT";
  const [title, setTitle] = useState(doa?.title ?? "");
  const [category, setCategory] = useState(doa?.category ?? "");
  const [arabic, setArabic] = useState(doa?.arabic ?? "");
  const [rumi, setRumi] = useState(doa?.rumi ?? "");
  const [meaning, setMeaning] = useState(doa?.meaning ?? "");
  const [source, setSource] = useState(doa?.source ?? "");
  const [favourite, setFavourite] = useState(doa?.favourite ?? false);
  const [answeredAt, setAnsweredAt] = useState(doa?.answeredAt ?? "");
  const [saving, setSaving] = useState(false);

  // Categories already in use come first, then the usual ones.
  const categories = [
    ...new Set([
      ...(life.data?.doas.filter((d) => d.kind === kind).map((d) => d.category) ?? []),
      ...(isHajat ? [] : DOA_CATEGORIES),
    ]),
  ].filter(Boolean);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await life.saveDoa(
      doa?.id ?? null,
      isHajat
        ? { kind, title, category, meaning, answeredAt: answeredAt || null }
        : { kind, title, category, arabic, rumi, meaning, source, favourite }
    );
    setSaving(false);
    if (saved) onClose();
  }

  async function handleDelete() {
    if (doa && (await life.removeDoa(doa.id))) onClose();
  }

  const noun = isHajat ? "hajat" : "doa";

  return (
    <Sheet title={doa ? `Edit ${noun}` : `Add ${noun}`} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Field label={isHajat ? "Hajat" : "Name"} hint={isHajat ? "What you're asking Allah for." : undefined}>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={isHajat ? "Diberi kerja yang berkat" : "Doa sebelum tidur"}
            className={inputClass}
          />
        </Field>

        {!isHajat && (
          <>
            <Field label="Arabic">
              <textarea
                dir="rtl"
                lang="ar"
                value={arabic}
                onChange={(e) => setArabic(e.target.value)}
                rows={4}
                className={`${textareaClass} font-arabic text-xl leading-loose`}
              />
            </Field>
            <Field label="Rumi" hint="How it reads, in Latin letters.">
              <textarea value={rumi} onChange={(e) => setRumi(e.target.value)} rows={3} className={textareaClass} />
            </Field>
          </>
        )}

        <Field label={isHajat ? "Details" : "Maksud"}>
          <textarea value={meaning} onChange={(e) => setMeaning(e.target.value)} rows={3} className={textareaClass} />
        </Field>

        <div className={`grid gap-3 ${isHajat ? "" : "sm:grid-cols-2"}`}>
          <Field label="Category">
            <input list="doa-categories" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass} />
            <datalist id="doa-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          {!isHajat && (
            <Field label="Rujukan">
              <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="HR Bukhari, Surah al-Baqarah 2:201…" className={inputClass} />
            </Field>
          )}
        </div>

        {isHajat ? (
          <Field label="Dimakbulkan on" hint="Leave empty while you're still asking.">
            <input type="date" value={answeredAt} onChange={(e) => setAnsweredAt(e.target.value)} className={inputClass} />
          </Field>
        ) : (
          <label className="flex items-center gap-3 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={favourite}
              onChange={(e) => setFavourite(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
            Favourite: show it first, and on the Today page
          </label>
        )}

        <SheetActions
          saving={saving}
          canSave={!!title.trim()}
          saveLabel={doa ? "Save" : `Add ${noun}`}
          onDelete={doa ? handleDelete : undefined}
        />
      </form>
    </Sheet>
  );
}
