import { Database, Download, Trash2, Upload } from "lucide-react";
import { UI_STRINGS as S } from "../uiStrings";

type DataPanelProps = {
  onExport: () => void;
  onImport: () => void;
  onReset: () => void;
  disabled: boolean;
};

export function DataPanel({ onExport, onImport, onReset, disabled }: DataPanelProps) {
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white/80 p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-900/60">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-100">
        <Database size={18} aria-hidden />
        {S.data.title}
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">
        {S.data.description}
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <button
          type="button"
          onClick={onExport}
          disabled={disabled}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-200/70 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600/70 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Download size={14} aria-hidden />
          {S.data.export}
        </button>
        <button
          type="button"
          onClick={onImport}
          disabled={disabled}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-200/70 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600/70 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Upload size={14} aria-hidden />
          {S.data.import}
        </button>
        <button
          type="button"
          onClick={onReset}
          disabled={disabled}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-200/70 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600/70 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Trash2 size={14} aria-hidden />
          {S.data.reset}
        </button>
      </div>
      <p className="mt-3 text-[11px] text-slate-400">
        {disabled ? S.data.backendHint : S.data.readyHint}
      </p>
    </section>
  );
}
