"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  createTask,
  deleteTask,
  restoreTemplates,
  updateTask,
  type Category,
  type Side,
  type Stage,
  type Task,
} from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { CATEGORIES, SIDES, STAGES, dueDateOf, formatDate, formatRM, isOverdue, taskTitle, toDateInput } from "@/lib/wedding";
import { useReadyWedding } from "../WeddingContext";
import { card, chip, dangerButton, input, label, primaryButton, secondaryButton } from "../ui";

type Filter = "all" | "todo" | "done";

export default function ChecklistPage() {
  const { t, lang } = useLang();
  const { wedding, update, setWedding } = useReadyWedding();
  const [filter, setFilter] = useState<Filter>("todo");
  const [who, setWho] = useState<Side | "all">("all");
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const visible = useMemo(
    () =>
      wedding.tasks.filter(
        (x) =>
          (filter === "all" || (filter === "done" ? x.done : !x.done)) &&
          (who === "all" || x.assignee === who || (who !== "BOTH" && x.assignee === "BOTH"))
      ),
    [wedding.tasks, filter, who]
  );

  async function toggle(task: Task) {
    const done = !task.done;
    update((w) => ({ ...w, tasks: w.tasks.map((x) => (x.id === task.id ? { ...x, done } : x)) }));
    try {
      const res = await updateTask(task.id, { done });
      update((w) => ({ ...w, tasks: w.tasks.map((x) => (x.id === task.id ? res.task : x)) }));
    } catch {
      update((w) => ({ ...w, tasks: w.tasks.map((x) => (x.id === task.id ? task : x)) }));
      setMessage(t("common.error"));
    }
  }

  async function restore() {
    try {
      const res = await restoreTemplates();
      setWedding(res.wedding);
      setMessage(t("checklist.restored", { n: res.added }));
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  const doneCount = wedding.tasks.filter((x) => x.done).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-ink-strong">{t("nav.checklist")}</h1>
          <p className="text-sm text-ink-muted">{t("checklist.progress", { done: doneCount, total: wedding.tasks.length })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={restore} className={secondaryButton}>
            {t("checklist.restore")}
          </button>
          <button type="button" onClick={() => setEditing("new")} className={primaryButton}>
            + {t("checklist.add")}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "todo", label: t("checklist.filterTodo") },
            { value: "done", label: t("checklist.filterDone") },
            { value: "all", label: t("common.all") },
          ]}
        />
        <select
          value={who}
          onChange={(e) => setWho(e.target.value as Side | "all")}
          aria-label={t("checklist.assignee")}
          className="rounded-full border border-paper-edge bg-paper-light px-3 py-1.5 text-sm text-ink-strong outline-none"
        >
          <option value="all">{t("checklist.assignee")}: {t("common.all")}</option>
          {SIDES.map((s) => (
            <option key={s} value={s}>
              {t(`assignee.${s}`)}
            </option>
          ))}
        </select>
        {message && (
          <span className="text-sm text-ink-muted" role="status">
            {message}
          </span>
        )}
      </div>

      {STAGES.map((stage) => {
        const tasks = visible
          .filter((x) => x.stage === stage)
          .sort(
            (a, b) =>
              (dueDateOf(a, wedding.weddingDate)?.getTime() ?? Infinity) - (dueDateOf(b, wedding.weddingDate)?.getTime() ?? Infinity) ||
              a.sortOrder - b.sortOrder
          );
        const all = wedding.tasks.filter((x) => x.stage === stage);
        if (tasks.length === 0) return null;
        return (
          <section key={stage} className={card}>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h2 className="font-semibold text-ink-strong">{t(`stage.${stage}`)}</h2>
              <span className="text-xs text-ink-muted">
                {all.filter((x) => x.done).length}/{all.length}
              </span>
            </div>
            <ul className="divide-y divide-paper-edge">
              {tasks.map((task) => {
                const due = dueDateOf(task, wedding.weddingDate);
                const late = isOverdue(task, wedding.weddingDate);
                return (
                  <li key={task.id} className="flex items-start gap-1 py-1.5">
                    {/* The label pads the tickbox out to a comfortable 40px tap target. */}
                    <label className="-ml-2 flex shrink-0 cursor-pointer items-center justify-center p-2.5">
                      <input
                        type="checkbox"
                        checked={task.done}
                        onChange={() => toggle(task)}
                        aria-label={taskTitle(task, lang)}
                        className="h-5 w-5 accent-lavender"
                      />
                    </label>
                    <button type="button" onClick={() => setEditing(task)} className="min-w-0 flex-1 py-1 text-left">
                      <span className={`block text-sm ${task.done ? "text-ink-muted line-through" : "text-ink-strong"}`}>
                        {taskTitle(task, lang)}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                        {due && (
                          <span className={late ? "font-semibold text-bad" : ""}>
                            {late ? `${t("checklist.overdue")} · ` : ""}
                            {formatDate(due, lang, { month: "short" })}
                          </span>
                        )}
                        <span className={`${chip} bg-paper-edge/60 text-ink`}>{t(`category.${task.category}`)}</span>
                        {task.assignee && <span className={`${chip} bg-lavender/10 text-lavender`}>{t(`assignee.${task.assignee}`)}</span>}
                        {task.cost !== null && (
                          <span className={`${chip} bg-gold/10 text-gold`}>
                            {formatRM(task.cost)}
                            {task.paid >= task.cost && task.cost > 0 ? " ✓" : ""}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {visible.length === 0 && <p className={`${card} text-center text-sm text-ink-muted`}>{t("checklist.nothing")}</p>}

      {editing && (
        <TaskEditor
          task={editing === "new" ? null : editing}
          weddingDate={wedding.weddingDate}
          onClose={() => setEditing(null)}
          onSaved={(task, deleted) => {
            update((w) => ({
              ...w,
              tasks: deleted
                ? w.tasks.filter((x) => x.id !== task.id)
                : w.tasks.some((x) => x.id === task.id)
                  ? w.tasks.map((x) => (x.id === task.id ? task : x))
                  : [...w.tasks, task],
            }));
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="inline-flex rounded-full border border-paper-edge bg-paper-light p-0.5 text-sm">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`rounded-full px-3 py-1 transition ${value === o.value ? "bg-lavender text-white dark:text-paper" : "text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function TaskEditor({
  task,
  weddingDate,
  onClose,
  onSaved,
}: {
  task: Task | null;
  weddingDate: string | null;
  onClose: () => void;
  onSaved: (task: Task, deleted?: boolean) => void;
}) {
  const { t, lang } = useLang();
  const shownTitle = task ? taskTitle(task, lang) : "";
  const [title, setTitle] = useState(shownTitle);
  const [stage, setStage] = useState<Stage>(task?.stage ?? "PERSIAPAN");
  const [category, setCategory] = useState<Category>(task?.category ?? "LAIN");
  const [dueDate, setDueDate] = useState(task?.dueDate ? toDateInput(task.dueDate) : "");
  const [assignee, setAssignee] = useState<Side | "">(task?.assignee ?? "");
  const [cost, setCost] = useState(task?.cost != null ? String(task.cost) : "");
  const [paid, setPaid] = useState(task?.paid ? String(task.paid) : "");
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const autoDue = task && task.dueOffsetDays !== null && weddingDate ? dueDateOf({ ...task, dueDate: null }, weddingDate) : null;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      ...(title !== shownTitle || !task ? { title } : {}),
      stage,
      category,
      dueDate: dueDate || null,
      assignee: assignee || null,
      cost: cost === "" ? null : Number(cost),
      paid: paid === "" ? 0 : Number(paid),
      notes: notes || null,
    };
    try {
      const res = task ? await updateTask(task.id, body) : await createTask(body);
      onSaved(res.task);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!task || !window.confirm(t("common.confirmDelete"))) return;
    try {
      await deleteTask(task.id);
      onSaved(task, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-editor-title"
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-paper-edge bg-paper-light p-6 shadow-2xl sm:rounded-3xl"
      >
        <h2 id="task-editor-title" className="font-serif text-2xl text-ink-strong">
          {task ? t("checklist.editTask") : t("checklist.newTask")}
        </h2>
        <form onSubmit={save} className="mt-4 space-y-4">
          <div>
            <label htmlFor="te-title" className={label}>{t("checklist.task")}</label>
            <input id="te-title" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} className={input} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="te-stage" className={label}>{t("checklist.stage")}</label>
              <select id="te-stage" value={stage} onChange={(e) => setStage(e.target.value as Stage)} className={input}>
                {STAGES.map((s) => (
                  <option key={s} value={s}>{t(`stage.${s}`)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="te-category" className={label}>{t("checklist.category")}</label>
              <select id="te-category" value={category} onChange={(e) => setCategory(e.target.value as Category)} className={input}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{t(`category.${c}`)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="te-due" className={label}>{t("checklist.due")}</label>
              <input id="te-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={input} />
              {autoDue && (
                <p className="mt-1 text-xs text-ink-muted">
                  {dueDate ? (
                    <button type="button" onClick={() => setDueDate("")} className="text-lavender hover:underline">
                      {t("checklist.useAuto")}
                    </button>
                  ) : (
                    t("checklist.dueAuto", { date: formatDate(autoDue, lang, { month: "short" }) })
                  )}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="te-assignee" className={label}>{t("checklist.assignee")}</label>
              <select id="te-assignee" value={assignee} onChange={(e) => setAssignee(e.target.value as Side | "")} className={input}>
                <option value="">{t("assignee.none")}</option>
                {SIDES.map((s) => (
                  <option key={s} value={s}>{t(`assignee.${s}`)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="te-cost" className={label}>{t("checklist.cost")}</label>
              <input id="te-cost" type="number" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} className={input} />
            </div>
            <div>
              <label htmlFor="te-paid" className={label}>{t("checklist.paid")}</label>
              <input id="te-paid" type="number" min="0" step="0.01" value={paid} onChange={(e) => setPaid(e.target.value)} className={input} />
            </div>
          </div>
          <div>
            <label htmlFor="te-notes" className={label}>{t("checklist.notes")}</label>
            <textarea id="te-notes" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} className={input} />
          </div>
          {error && <p className="text-sm text-bad" role="alert">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {task ? (
              <button type="button" onClick={remove} className={dangerButton}>
                {t("common.delete")}
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className={secondaryButton}>
                {t("common.cancel")}
              </button>
              <button type="submit" disabled={busy} className={primaryButton}>
                {busy ? t("common.saving") : t("common.save")}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
