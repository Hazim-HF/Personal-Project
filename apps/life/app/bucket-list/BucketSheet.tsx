"use client";

import { useState, type FormEvent } from "react";
import type { BucketItem } from "@/lib/api";
import type { Life } from "@/app/components/useLife";
import { Field, Sheet, SheetActions, inputClass, textareaClass } from "@/app/components/ui";
import { BUCKET_CATEGORIES } from "@/lib/life";

// Add or edit something on the bucket list.
export default function BucketSheet({
  life,
  item,
  category: initialCategory,
  onClose,
}: {
  life: Life;
  item: BucketItem | null;
  category?: string;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [category, setCategory] = useState(item?.category ?? initialCategory ?? BUCKET_CATEGORIES[0]);
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [doneAt, setDoneAt] = useState(item?.doneAt ?? "");
  const [saving, setSaving] = useState(false);

  const categories = [...new Set([...BUCKET_CATEGORIES, ...(life.data?.bucket.map((b) => b.category) ?? [])])];

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await life.saveBucketItem(item?.id ?? null, { title, category, notes, doneAt: doneAt || null });
    setSaving(false);
    if (saved) onClose();
  }

  async function handleDelete() {
    if (item && (await life.removeBucketItem(item.id))) onClose();
  }

  return (
    <Sheet title={item ? "Edit bucket list item" : "Add to bucket list"} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Field label="What">
          <textarea required value={title} onChange={(e) => setTitle(e.target.value)} rows={2} className={textareaClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category" hint="Pick one or type a new one.">
            <input required list="bucket-categories" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass} />
            <datalist id="bucket-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Done on" hint="Empty until it's done.">
            <input type="date" value={doneAt} onChange={(e) => setDoneAt(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <Field label="Notes">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className={textareaClass} />
        </Field>
        <SheetActions
          saving={saving}
          canSave={!!title.trim() && !!category.trim()}
          saveLabel={item ? "Save" : "Add"}
          onDelete={item ? handleDelete : undefined}
        />
      </form>
    </Sheet>
  );
}
