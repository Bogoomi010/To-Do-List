import {
  BarChart3,
  Bug,
  Database,
  Moon,
  Plus,
  PlusCircle,
  Sun,
} from "lucide-react";
import { UI_STRINGS as S } from "../uiStrings";

type HeaderBarProps = {
  newColumnTitle: string;
  onChangeNewColumnTitle: (value: string) => void;
  onAddColumn: () => void;
  onOpenTaskModal: () => void;
  onToggleTheme: () => void;
  darkMode: boolean;
  completionSummary: string;
  notificationHint?: string;
  onOpenCompletion: () => void;
  onOpenDebug: () => void;
  onOpenData: () => void;
  showDebugButton: boolean;
};

export function HeaderBar({
  newColumnTitle,
  onChangeNewColumnTitle,
  onAddColumn,
  onOpenTaskModal,
  onToggleTheme,
  darkMode,
  completionSummary,
  notificationHint,
  onOpenCompletion,
  onOpenDebug,
  onOpenData,
  showDebugButton,
}: HeaderBarProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-slate-400">
          {S.header.subtitle}
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-slate-100">
          {S.header.title}
        </h1>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">
          {completionSummary}
        </p>
        {notificationHint ? (
          <p className="mt-2 text-xs text-amber-500">{notificationHint}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200/70 bg-white/80 px-3 py-2 shadow-sm dark:border-slate-700/70 dark:bg-slate-900/60">
          <input
            value={newColumnTitle}
            onChange={(event) => onChangeNewColumnTitle(event.target.value)}
            placeholder={S.newColumn.placeholder}
            className="w-40 bg-transparent text-sm font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <button
            type="button"
            onClick={onAddColumn}
            className="flex h-9 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
          >
            <Plus size={16} aria-hidden />
            {S.newColumn.addButton}
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenTaskModal}
          className="flex h-9 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
        >
          <PlusCircle size={16} aria-hidden />
          {S.newTask.openButton}
        </button>
        <button
          type="button"
          onClick={onOpenCompletion}
          className="flex h-9 items-center gap-2 rounded-xl border border-slate-200/70 px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700/70 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <BarChart3 size={16} aria-hidden />
          {S.header.openCompletion}
        </button>
        <button
          type="button"
          onClick={onOpenData}
          className="flex h-9 items-center gap-2 rounded-xl border border-slate-200/70 px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700/70 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Database size={16} aria-hidden />
          {S.header.openData}
        </button>
        {showDebugButton ? (
          <button
            type="button"
            onClick={onOpenDebug}
            className="flex h-9 items-center gap-2 rounded-xl border border-amber-200/70 px-4 text-sm font-semibold text-amber-600 transition hover:bg-amber-50 dark:border-amber-500/40 dark:text-amber-300 dark:hover:bg-slate-800"
          >
            <Bug size={16} aria-hidden />
            {S.debug.openButton}
          </button>
        ) : null}
        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-xl border border-slate-200/70 px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700/70 dark:text-slate-200 dark:hover:bg-slate-800"
          onClick={onToggleTheme}
        >
          {darkMode ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
          {darkMode ? S.windowControls.lightMode : S.windowControls.darkMode}
        </button>
      </div>
    </header>
  );
}
