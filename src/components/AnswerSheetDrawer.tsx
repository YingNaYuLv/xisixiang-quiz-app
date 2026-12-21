import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export type SheetStatus = 'unanswered' | 'correct' | 'wrong';

interface AnswerSheetDrawerProps {
  open: boolean;
  onClose: () => void;
  total: number;
  currentIndex: number;
  statuses: SheetStatus[];
  requeuedFlags?: boolean[];
  onJump: (index: number) => void;
}

export const AnswerSheetDrawer: React.FC<AnswerSheetDrawerProps> = ({
  open,
  onClose,
  total,
  currentIndex,
  statuses,
  requeuedFlags,
  onJump,
}) => {
  const { registerBackOverlay } = useApp();

  useEffect(() => {
    if (!open) return;
    return registerBackOverlay('answer-sheet', onClose);
  }, [open, onClose, registerBackOverlay]);

  if (!open) return null;

  const correctCount = statuses.filter((s) => s === 'correct').length;
  const wrongCount = statuses.filter((s) => s === 'wrong').length;
  const unansweredCount = total - correctCount - wrongCount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-slate-950/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="答题卡"
        className="animate-sheet-up safe-bottom flex max-h-[78vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-[#17202A]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-[16px] font-semibold text-slate-900 dark:text-slate-100">
              答题卡
            </h3>
            <p className="mt-0.5 text-[12px] text-slate-500 tabular-nums dark:text-slate-400">
              对 {correctCount} · 错 {wrongCount} · 未做 {unansweredCount}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭答题卡"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 active:scale-95 dark:bg-slate-800 dark:text-slate-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 px-5 py-2.5 text-[12px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-500" /> 当前
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> 已对
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> 已错
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-800" /> 未做
          </span>
        </div>

        <div className="grid grid-cols-6 gap-2.5 overflow-y-auto px-5 py-4 pb-8">
          {Array.from({ length: total }, (_, idx) => {
            const st = statuses[idx] ?? 'unanswered';
            const isCurrent = idx === currentIndex;
            const isRequeued = Boolean(requeuedFlags?.[idx]);
            let cls =
              'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300';
            if (st === 'correct') {
              cls =
                'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
            } else if (st === 'wrong') {
              cls =
                'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
            }
            if (isCurrent) {
              cls += ' ring-2 ring-teal-500 ring-offset-2 ring-offset-white dark:ring-offset-[#17202A] font-bold';
            }

            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onJump(idx);
                  onClose();
                }}
                className={`relative flex h-11 items-center justify-center rounded-xl border text-[13px] font-medium tabular-nums transition active:scale-95 ${cls}`}
              >
                {idx + 1}
                {isRequeued && (
                  <span
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500"
                    title="复现巩固"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
