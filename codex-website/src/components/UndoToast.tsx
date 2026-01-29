import { CheckCircle2 } from "lucide-react";
import { UI_STRINGS as S } from "../uiStrings";

type UndoToastProps = {
  title: string;
  targetLabel: string;
};

export function UndoToast({ title, targetLabel }: UndoToastProps) {
  return (
    <div className="fixed bottom-6 right-6 z-50 w-[280px] rounded-2xl border border-emerald-200/70 bg-white/95 p-4 text-slate-900 shadow-lg backdrop-blur dark:border-emerald-500/40 dark:bg-slate-900/90 dark:text-slate-100">
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-emerald-500">
        <CheckCircle2 size={14} aria-hidden />
        {S.toast.moved}
      </p>
      <p className="mt-2 text-sm font-semibold">{title}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
        {S.toast.movedTo(targetLabel)}
      </p>
    </div>
  );
}
