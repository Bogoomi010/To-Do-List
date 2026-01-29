import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Column } from "../types";
import { UI_STRINGS as S } from "../uiStrings";

type TaskColumnProps = {
  column: Column;
  isDragging: boolean;
  isDragOver: boolean;
  disableReorder: boolean;
  onToggleComplete: (taskId: string) => void;
  onDragStart: (event: React.DragEvent<HTMLElement>) => void;
  onDragEnter: (event: React.DragEvent<HTMLElement>) => void;
  onDragLeave: () => void;
  onDragOver: (event: React.DragEvent<HTMLElement>) => void;
  onDrop: (event: React.DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  formatDueLabel: (value: string) => string;
  onDeleteColumn: () => void;
};

export function TaskColumn({
  column,
  isDragging,
  isDragOver,
  disableReorder,
  onToggleComplete,
  onDragStart,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  onDragEnd,
  formatDueLabel,
  onDeleteColumn,
}: TaskColumnProps) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const filteredTasks = useMemo(() => {
    if (!normalizedQuery) return column.tasks;
    return column.tasks.filter((task) => {
      const title = task.title.toLowerCase();
      const description = task.description.toLowerCase();
      return title.includes(normalizedQuery) || description.includes(normalizedQuery);
    });
  }, [column.tasks, normalizedQuery]);

  return (
    <section
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`flex h-full min-h-0 min-w-[260px] flex-1 flex-col gap-3 rounded-2xl border-2 border-slate-700/80 bg-slate-100/60 p-4 text-slate-800 shadow-sm transition dark:border-slate-200/70 dark:bg-slate-800/40 dark:text-slate-100 ${
        isDragging ? "ring-2 ring-amber-300/80" : ""
      } ${isDragOver ? "ring-2 ring-slate-400/80" : ""}`}
    >
      <header
        draggable={!disableReorder}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        className="flex cursor-grab select-none items-center justify-between gap-2 active:cursor-grabbing"
      >
        <div>
          <h2 className="font-display text-lg font-bold">{column.title}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-300">
            {S.column.taskCount(column.tasks.length)}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onDeleteColumn}
            className="flex items-center gap-1 rounded-md border border-slate-200/70 px-2 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600/70 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            title={S.column.deleteLabel}
            onDragStart={(event) => event.stopPropagation()}
          >
            <Trash2 size={14} aria-hidden />
            {S.column.deleteButton}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {isDragOver ? (
          <div className="rounded-lg border border-slate-200/70 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-slate-600/70 dark:bg-slate-900/70 dark:text-slate-200">
            {S.column.dropHint}
          </div>
        ) : null}
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={S.column.searchPlaceholder}
          onDragStart={(event) => event.stopPropagation()}
          className="rounded-lg border border-slate-200/80 bg-white/90 px-3 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-300 dark:border-slate-600/70 dark:bg-slate-900/70 dark:text-slate-100"
        />
        {filteredTasks.map((task) => (
          <article
            key={task.id}
            className="rounded-lg border border-white/70 bg-white/70 p-3 text-sm text-slate-900 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="truncate text-base font-semibold">{task.title}</h3>
                <p className="text-xs text-slate-700">{task.description}</p>
              </div>
              <button
                type="button"
                onClick={() => onToggleComplete(task.id)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                  task.completed
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {task.completed ? S.task.statusDone : S.task.statusDoing}
              </button>
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
                {S.task.scheduleLabel}
              </span>
              <span>{formatDueLabel(task.due)}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
