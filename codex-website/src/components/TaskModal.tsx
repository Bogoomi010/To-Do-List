import { Calendar } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Column, TaskDraft } from "../types";
import { UI_STRINGS as S } from "../uiStrings";

type QuickDuePreset = {
  id: string;
  label: string;
  getValue: () => string;
};

type TaskModalProps = {
  isOpen: boolean;
  taskDraft: TaskDraft;
  taskColumnId: string;
  columnOrder: string[];
  columns: Record<string, Column>;
  quickDuePresets: QuickDuePreset[];
  onChangeDraft: (draft: TaskDraft) => void;
  onChangeColumn: (columnId: string) => void;
  onClose: () => void;
  onSubmit: (event: React.FormEvent) => void;
};

export function TaskModal({
  isOpen,
  taskDraft,
  taskColumnId,
  columnOrder,
  columns,
  quickDuePresets,
  onChangeDraft,
  onChangeColumn,
  onClose,
  onSubmit,
}: TaskModalProps) {
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("09:00");
  const [useTime, setUseTime] = useState(false);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const syncDraftDue = (nextDate: string, nextTime: string, nextUseTime: boolean) => {
    const nextDue = nextDate
      ? nextUseTime && nextTime
        ? `${nextDate}T${nextTime}`
        : nextDate
      : "";
    onChangeDraft({ ...taskDraft, due: nextDue });
  };

  const applyDueString = (value: string) => {
    if (!value) {
      setDueDate("");
      setUseTime(false);
      syncDraftDue("", "", false);
      return;
    }
    const [datePart, timePart] = value.split("T");
    setDueDate(datePart ?? "");
    if (timePart) {
      setUseTime(true);
      setDueTime(timePart.slice(0, 5));
      syncDraftDue(datePart ?? "", timePart.slice(0, 5), true);
    } else {
      setUseTime(false);
      syncDraftDue(datePart ?? "", dueTime, false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (!taskDraft.due) {
      setDueDate("");
      setUseTime(false);
      return;
    }
    const [datePart, timePart] = taskDraft.due.split("T");
    setDueDate(datePart ?? "");
    if (timePart) {
      setUseTime(true);
      setDueTime(timePart.slice(0, 5));
    } else {
      setUseTime(false);
    }
  }, [isOpen, taskDraft.due]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-[420px] max-w-[92vw] rounded-2xl border border-slate-200/70 bg-white/95 p-6 shadow-card dark:border-slate-700/70 dark:bg-slate-900/90">
        <h2 className="font-display text-xl font-bold text-slate-800 dark:text-slate-100">
          {S.newTask.modalTitle}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
          {S.newTask.modalDescription}
        </p>
        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
          <input
            value={taskDraft.title}
            onChange={(event) => onChangeDraft({ ...taskDraft, title: event.target.value })}
            placeholder={S.newTask.titlePlaceholder}
            className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700/70 dark:bg-slate-800 dark:text-slate-100"
          />
          <textarea
            value={taskDraft.description}
            onChange={(event) =>
              onChangeDraft({ ...taskDraft, description: event.target.value })
            }
            placeholder={S.newTask.descriptionPlaceholder}
            rows={4}
            className="resize-none rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700/70 dark:bg-slate-800 dark:text-slate-100"
          />
          <div className="grid gap-2 sm:grid-cols-[1.4fr,0.9fr]">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 dark:text-slate-300">
              <span className="flex items-center gap-2">
                <Calendar size={14} aria-hidden />
                {S.newTask.dateLabel}
              </span>
              <div className="relative">
                <input
                  ref={dateInputRef}
                  type="date"
                  value={dueDate}
                  onChange={(event) => {
                    const nextDate = event.target.value;
                    setDueDate(nextDate);
                    syncDraftDue(nextDate, dueTime, useTime);
                  }}
                  className="w-full rounded-lg border border-slate-200/80 bg-white px-3 py-2 pr-10 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700/70 dark:bg-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (dateInputRef.current?.showPicker) {
                      dateInputRef.current.showPicker();
                    } else {
                      dateInputRef.current?.focus();
                    }
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  aria-label={S.newTask.datePickerAria}
                >
                  <Calendar size={16} aria-hidden />
                </button>
              </div>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 dark:text-slate-300">
              {S.newTask.timeLabel}
              <input
                type="time"
                value={dueTime}
                onChange={(event) => {
                  const nextTime = event.target.value;
                  setDueTime(nextTime);
                  if (useTime) {
                    syncDraftDue(dueDate, nextTime, true);
                  }
                }}
                disabled={!useTime}
                className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700/70 dark:bg-slate-800 dark:text-slate-100 dark:disabled:bg-slate-800/60"
              />
            </label>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-300">
            <input
              type="checkbox"
              checked={useTime}
              onChange={(event) => {
                const nextUseTime = event.target.checked;
                setUseTime(nextUseTime);
                const nextTime = dueTime || "09:00";
                if (nextUseTime && !dueTime) {
                  setDueTime(nextTime);
                }
                syncDraftDue(dueDate, nextTime, nextUseTime);
              }}
              className="relative h-4 w-4 appearance-none rounded border border-slate-300 bg-white text-slate-800 focus:ring-slate-400 checked:border-slate-500 checked:bg-white checked:after:absolute checked:after:left-[3px] checked:after:top-[3px] checked:after:h-2 checked:after:w-2 checked:after:rounded-sm checked:after:bg-slate-800 checked:after:content-['']"
            />
            <span>{S.newTask.timeToggle}</span>
          </div>
          <div className="rounded-lg border border-slate-200/70 bg-slate-50 px-3 py-2 dark:border-slate-700/70 dark:bg-slate-800/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-slate-400">
              {S.newTask.quickPresetsLabel}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {quickDuePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyDueString(preset.getValue())}
                  className="rounded-full border border-slate-200/70 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600/70 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <select
            value={taskColumnId}
            onChange={(event) => onChangeColumn(event.target.value)}
            className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700/70 dark:bg-slate-800 dark:text-slate-100"
          >
            {columnOrder.map((columnId) => (
              <option key={columnId} value={columnId}>
                {columns[columnId]?.title ?? columnId}
              </option>
            ))}
          </select>
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200/70 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700/70 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {S.newTask.close}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              {S.newTask.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
