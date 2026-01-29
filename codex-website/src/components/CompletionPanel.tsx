import { CompletionEvent, CompletionStats } from "../types";
import { UI_STRINGS as S } from "../uiStrings";

type CompletionPanelProps = {
  completionStats: CompletionStats;
  latestCompletionLabel: string;
  currentCompletedCount: number;
  completionHistory: CompletionEvent[];
  maxHistory: number;
  formatShortDateTime: (value: string, fallback: string) => string;
};

export function CompletionPanel({
  completionStats,
  latestCompletionLabel,
  currentCompletedCount,
  completionHistory,
  maxHistory,
  formatShortDateTime,
}: CompletionPanelProps) {
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white/80 p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-900/60">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-slate-400">
            {S.dashboard.completionLabel}
          </p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {S.dashboard.completionTitle}
          </h2>
        </div>
        <p className="text-xs text-slate-400">{S.dashboard.maxLabel(maxHistory)}</p>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
          <p className="text-[11px] uppercase tracking-[0.3em] text-slate-400">
            {S.dashboard.totalCompletions}
          </p>
          <p className="mt-1 text-lg font-semibold">{completionStats.totalCompleted}</p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
          <p className="text-[11px] uppercase tracking-[0.3em] text-slate-400">
            {S.dashboard.lastDone}
          </p>
          <p className="mt-1 text-sm font-semibold">{latestCompletionLabel}</p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
          <p className="text-[11px] uppercase tracking-[0.3em] text-slate-400">
            {S.dashboard.currentDone}
          </p>
          <p className="mt-1 text-lg font-semibold">{currentCompletedCount}</p>
        </div>
      </div>
      <div className="mt-3">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-300">
          {S.dashboard.recentCompletions}
        </p>
        <ul className="mt-2 max-h-[220px] space-y-2 overflow-y-auto pr-1 text-xs text-slate-500 dark:text-slate-300">
          {completionHistory.slice(0, maxHistory).map((event) => (
            <li key={`${event.taskId}-${event.completedAt}`}>
              <span className="font-semibold text-slate-700 dark:text-slate-100">
                {event.title}
              </span>{" "}
              · {formatShortDateTime(event.completedAt, S.time.unknown)}
            </li>
          ))}
          {!completionHistory.length ? (
            <li className="text-slate-400">{S.emptyStates.noCompletions}</li>
          ) : null}
        </ul>
      </div>
    </section>
  );
}
