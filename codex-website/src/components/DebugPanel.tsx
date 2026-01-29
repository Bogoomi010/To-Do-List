import { Column, ColumnDragEvent } from "../types";
import { UI_STRINGS as S } from "../uiStrings";

type DebugPanelProps = {
  columnDragHistory: ColumnDragEvent[];
  columns: Record<string, Column>;
  maxHistory: number;
  formatShortDateTime: (value: string, fallback: string) => string;
};

export function DebugPanel({
  columnDragHistory,
  columns,
  maxHistory,
  formatShortDateTime,
}: DebugPanelProps) {
  return (
    <section className="rounded-2xl border border-amber-200/60 bg-amber-50/60 p-4 shadow-sm dark:border-amber-500/30 dark:bg-slate-900/60">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-amber-500">
            {S.debug.label}
          </p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {S.debug.columnDragTitle}
          </h2>
        </div>
        <p className="text-xs text-slate-400">{S.dashboard.maxLabel(maxHistory)}</p>
      </div>
      <ul className="mt-3 max-h-[220px] space-y-2 overflow-y-auto pr-1 text-xs text-slate-600 dark:text-slate-300">
        {columnDragHistory.slice(0, maxHistory).map((event) => (
          <li key={`${event.columnId}-${event.movedAt}`}>
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {columns[event.columnId]?.title ?? event.columnId}
            </span>{" "}
            #{event.fromIndex + 1} → #{event.toIndex + 1} ·{" "}
            {formatShortDateTime(event.movedAt, S.time.unknown)}
          </li>
        ))}
        {!columnDragHistory.length ? (
          <li className="text-slate-400">{S.emptyStates.noDragEvents}</li>
        ) : null}
      </ul>
    </section>
  );
}
