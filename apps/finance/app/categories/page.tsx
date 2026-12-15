"use client";

import { useMemo, useState, type FormEvent } from "react";
import { createCategory, deleteCategory, getCategories, getTransactions, updateCategory, type Category, type CategoryType } from "@/lib/api";
import { ConfirmButton, Field, FormError, Page, inputClass, messageOf, primaryClass, smallClass, usePageData } from "@/app/components/ui";
import { Card, Segmented } from "@/app/tax/ui";

// The built-in categories, and ones you add yourself.

async function load() {
  const [categories, transactions] = await Promise.all([getCategories(), getTransactions({ all: true })]);
  return { categories: categories.categories, transactions: transactions.transactions };
}

export default function CategoriesPage() {
  const { data, setData, error } = usePageData(load);
  const [type, setType] = useState<CategoryType>("EXPENSE");
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const uses = useMemo(() => {
    const out = new Map<string, number>();
    for (const tx of data?.transactions ?? []) if (tx.category) out.set(tx.category.id, (out.get(tx.category.id) ?? 0) + 1);
    return out;
  }, [data]);

  const setCategories = (change: (list: Category[]) => Category[]) => setData((d) => d && { ...d, categories: change(d.categories) });

  async function add(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const { category } = await createCategory({ name, type, icon: icon || undefined });
      setCategories((list) => [...list, category]);
      setName("");
      setIcon("");
    } catch (err) {
      setFormError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  const list = (data?.categories ?? []).filter((c) => c.type === type);
  const mine = list.filter((c) => c.userId);
  const builtIn = list.filter((c) => !c.userId);

  return (
    <Page title="Categories" subtitle="Add your own next to the built-in ones. They show up everywhere you pick a category." loading={!data} error={error}>
      {data && (
        <div className="space-y-6">
          <Segmented
            label="Type"
            options={[
              { id: "EXPENSE", label: "Spending" },
              { id: "INCOME", label: "Income" },
            ]}
            value={type}
            onChange={setType}
          />

          <Card title="Yours">
            {mine.length === 0 ? (
              <p className="text-sm text-slate-400">None yet.</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {mine.map((c) => (
                  <OwnRow
                    key={c.id}
                    category={c}
                    uses={uses.get(c.id) ?? 0}
                    onChanged={(next) => setCategories((l) => l.map((x) => (x.id === next.id ? next : x)))}
                    onDeleted={() => setCategories((l) => l.filter((x) => x.id !== c.id))}
                  />
                ))}
              </ul>
            )}
            <form onSubmit={add} className="mt-4 grid grid-cols-[1fr_5rem] items-end gap-3 border-t border-white/10 pt-4 sm:grid-cols-[1fr_5rem_auto]">
              <Field label={type === "EXPENSE" ? "New spending category" : "New income category"}>
                <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={type === "EXPENSE" ? "e.g. Pets" : "e.g. Freelance"} className={inputClass} />
              </Field>
              <Field label="Emoji">
                <input value={icon} maxLength={8} onChange={(e) => setIcon(e.target.value)} placeholder="🐈" className={inputClass} />
              </Field>
              <button type="submit" disabled={saving} className={`${primaryClass} col-span-2 sm:col-span-1`}>
                {saving ? "Adding..." : "Add"}
              </button>
            </form>
            <div className="mt-2">
              <FormError>{formError}</FormError>
            </div>
          </Card>

          <Card title="Built in" subtitle="Shared by everyone, so these stay as they are">
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {builtIn.map((c) => (
                <li key={c.id} className="flex items-center gap-3 border-b border-white/5 py-2.5 text-sm">
                  <span aria-hidden className="text-lg">
                    {c.icon}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-slate-200">{c.name}</span>
                  <span className="tabular-nums text-slate-400">{uses.get(c.id) ?? 0}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </Page>
  );
}

function OwnRow({ category, uses, onChanged, onDeleted }: { category: Category; uses: number; onChanged: (c: Category) => void; onDeleted: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [icon, setIcon] = useState(category.icon ?? "");
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const { category: next } = await updateCategory(category.id, { name, icon });
      onChanged(next);
      setEditing(false);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <li className="py-3">
      {editing ? (
        <form onSubmit={save} className="flex flex-wrap items-center gap-2">
          <input aria-label="Emoji" value={icon} maxLength={8} onChange={(e) => setIcon(e.target.value)} className={`${inputClass} !w-16`} />
          <input aria-label="Name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} min-w-0 !w-auto flex-1`} />
          <button type="submit" className={smallClass}>
            Save
          </button>
          <button type="button" onClick={() => setEditing(false)} className={smallClass}>
            Cancel
          </button>
        </form>
      ) : (
        <div className="flex items-center gap-3">
          <span aria-hidden className="w-6 text-center text-lg">
            {category.icon ?? "•"}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-white">{category.name}</span>
            <span className="block text-xs text-slate-400">
              {uses} {uses === 1 ? "transaction" : "transactions"}
            </span>
          </span>
          <button onClick={() => setEditing(true)} className={smallClass}>
            Edit
          </button>
          <ConfirmButton
            label="Delete"
            confirm={uses ? `Delete, leave ${uses} uncategorized` : "Yes, delete"}
            onConfirm={async () => {
              setError(null);
              try {
                await deleteCategory(category.id);
                onDeleted();
              } catch (err) {
                setError(messageOf(err));
              }
            }}
          />
        </div>
      )}
      <FormError>{error}</FormError>
    </li>
  );
}
