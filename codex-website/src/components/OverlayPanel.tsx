import { X } from "lucide-react";
import { ReactNode } from "react";
import { UI_STRINGS as S } from "../uiStrings";

type OverlayPanelProps = {
  isOpen: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
};

export function OverlayPanel({
  isOpen,
  title,
  description,
  children,
  onClose,
}: OverlayPanelProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-[640px] max-w-[92vw] rounded-2xl border border-slate-200/70 bg-white/95 p-6 shadow-card dark:border-slate-700/70 dark:bg-slate-900/90">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-800 dark:text-slate-100">
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 rounded-lg border border-slate-200/70 px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700/70 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <X size={14} aria-hidden />
            {S.common.close}
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
