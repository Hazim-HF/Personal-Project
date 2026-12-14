"use client";

import { useState, type FormEvent } from "react";
import type { Priority, Wish, WishStatus } from "@/lib/api";
import type { Life } from "@/app/components/useLife";
import { Field, Sheet, SheetActions, inputClass, textareaClass } from "@/app/components/ui";
import { PRIORITIES, WISH_STATUSES, todayKey } from "@/lib/life";

const money = (v: number | null) => (v === null ? "" : String(v));
const parseMoney = (v: string) => (v.trim() === "" ? null : Number(v));

// Add or edit something on the wishlist. Once it's bought: when, what it
// cost, and whether it was worth it.
export default function WishSheet({ life, wish, onClose }: { life: Life; wish: Wish | null; onClose: () => void }) {
  const [name, setName] = useState(wish?.name ?? "");
  const [why, setWhy] = useState(wish?.why ?? "");
  const [price, setPrice] = useState(money(wish?.price ?? null));
  const [priority, setPriority] = useState<Priority>(wish?.priority ?? "MEDIUM");
  const [status, setStatus] = useState<WishStatus>(wish?.status ?? "WANTED");
  const [url, setUrl] = useState(wish?.url ?? "");
  const [boughtAt, setBoughtAt] = useState(wish?.boughtAt ?? "");
  const [paid, setPaid] = useState(money(wish?.paid ?? null));
  const [review, setReview] = useState(wish?.review ?? "");
  const [saving, setSaving] = useState(false);

  const bought = status === "BOUGHT";

  function changeStatus(next: WishStatus) {
    setStatus(next);
    // Filled in for you the first time it's marked bought.
    if (next === "BOUGHT") {
      if (!boughtAt) setBoughtAt(todayKey());
      if (!paid) setPaid(price);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await life.saveWish(wish?.id ?? null, {
      name,
      why,
      price: parseMoney(price),
      priority,
      status,
      url,
      boughtAt: bought ? boughtAt || null : null,
      paid: bought ? parseMoney(paid) : null,
      review: bought ? review : "",
    });
    setSaving(false);
    if (saved) onClose();
  }

  async function handleDelete() {
    if (wish && (await life.removeWish(wish.id))) onClose();
  }

  return (
    <Sheet title={wish ? "Edit wish" : "Add to wishlist"} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Field label="Item">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Why I want it">
          <textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={2} className={textareaClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Est. price (RM)">
            <input type="number" inputMode="decimal" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Priority">
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className={inputClass}>
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value} className="bg-slate-900">
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Status">
            <select value={status} onChange={(e) => changeStatus(e.target.value as WishStatus)} className={inputClass}>
              {WISH_STATUSES.map((s) => (
                <option key={s.value} value={s.value} className="bg-slate-900">
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Link">
            <input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="shopee.com.my/…" className={inputClass} />
          </Field>
        </div>

        {bought && (
          <div className="space-y-4 rounded-2xl border border-emerald-300/20 bg-emerald-300/5 p-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bought on">
                <input type="date" value={boughtAt} onChange={(e) => setBoughtAt(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Paid (RM)">
                <input type="number" inputMode="decimal" min="0" step="0.01" value={paid} onChange={(e) => setPaid(e.target.value)} className={inputClass} />
              </Field>
            </div>
            <Field label="Worth it?">
              <textarea value={review} onChange={(e) => setReview(e.target.value)} rows={2} className={textareaClass} />
            </Field>
          </div>
        )}

        <SheetActions saving={saving} canSave={!!name.trim()} saveLabel={wish ? "Save" : "Add"} onDelete={wish ? handleDelete : undefined} />
      </form>
    </Sheet>
  );
}
