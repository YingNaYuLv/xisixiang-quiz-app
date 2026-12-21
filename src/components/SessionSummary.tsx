import React from 'react';
import { Award, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import type { QuizMode } from '../types/quiz';

interface SessionSummaryProps {
  mode: QuizMode;
  title: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  elapsedSeconds: number;
  dueCount?: number;
  newCount?: number;
  fuzzyCount?: number;
  requeuedCount?: number;
  onContinueNextGroup?: () => void;
  onRetryWrong?: () => void;
  onBack: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}秒`;
  return `${m}分${s}秒`;
}

export const SessionSummary: React.FC<SessionSummaryProps> = ({
  mode,
  title,
  totalQuestions,
  correctCount,
  wrongCount,
  elapsedSeconds,
  dueCount = 0,
  newCount = 0,
  fuzzyCount = 0,
  requeuedCount = 0,
  onContinueNextGroup,
  onRetryWrong,
  onBack,
}) => {
  const accuracy =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const isEbbinghaus = mode === 'ebbinghaus';

  return (
    <div className="safe-top safe-bottom flex min-h-screen flex-col justify-between bg-[#F7F8FA] px-5 py-8 dark:bg-[#0E141B]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <div className="card-surface animate-fade-in rounded-3xl p-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
            {isEbbinghaus ? (
              <Sparkles className="h-8 w-8" />
            ) : accuracy >= 60 ? (
              <Award className="h-8 w-8" />
            ) : (
              <CheckCircle2 className="h-8 w-8" />
            )}
          </div>

          <h2 className="mt-4 text-[21px] font-bold text-slate-900 dark:text-slate-100">
            {isEbbinghaus ? '本组复习全部通关！' : `${title}完成`}
          </h2>
          <p className="mt-1.5 text-[13px] text-slate-500 dark:text-slate-400">
            {isEbbinghaus
              ? '本组新学与复现题均已巩固完成，用时 ' + formatDuration(elapsedSeconds)
              : `共完成 ${totalQuestions} 题 · 用时 ${formatDuration(elapsedSeconds)}`}
          </p>

          <div className="my-6 flex items-baseline justify-center gap-1">
            <span className="text-[48px] font-bold leading-none tracking-tight text-teal-600 tabular-nums dark:text-teal-400">
              {accuracy}
            </span>
            <span className="text-[18px] font-semibold text-teal-600/80 dark:text-teal-400/80">
              %
            </span>
          </div>
          <p className="-mt-4 text-[12px] text-slate-400 dark:text-slate-500">
            {isEbbinghaus ? '首轮作答正确率' : '本轮正确率'}
          </p>

          <div className="mt-6 grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-emerald-50/80 px-2 py-3 dark:bg-emerald-950/30">
              <div className="text-[18px] font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                {correctCount}
              </div>
              <div className="mt-0.5 text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                首轮答对
              </div>
            </div>
            <div className="rounded-2xl bg-rose-50/80 px-2 py-3 dark:bg-rose-950/30">
              <div className="text-[18px] font-bold text-rose-500 tabular-nums dark:text-rose-400">
                {wrongCount}
              </div>
              <div className="mt-0.5 text-[11px] text-rose-600/80 dark:text-rose-300/80">
                首轮答错
              </div>
            </div>
            <div className="rounded-2xl bg-slate-100 px-2 py-3 dark:bg-slate-800/70">
              <div className="text-[18px] font-bold text-slate-700 tabular-nums dark:text-slate-200">
                {isEbbinghaus ? fuzzyCount : totalQuestions}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {isEbbinghaus ? '标记模糊' : '总题数'}
              </div>
            </div>
          </div>

          {isEbbinghaus && (
            <div className="mt-3 flex items-center justify-center gap-4 rounded-xl bg-slate-50 px-3 py-2 text-[12px] text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              <span>复习 {dueCount} 题</span>
              <span>·</span>
              <span>新学 {newCount} 题</span>
              <span>·</span>
              <span>复现 {requeuedCount} 次</span>
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto mt-6 flex w-full max-w-md flex-col gap-3">
        {isEbbinghaus && onContinueNextGroup && (
          <button
            type="button"
            onClick={onContinueNextGroup}
            className="min-h-[50px] w-full rounded-2xl bg-teal-600 text-[15px] font-semibold text-white shadow-sm shadow-teal-600/20 transition active:scale-[0.98] hover:bg-teal-700"
          >
            继续下一组
          </button>
        )}
        {!isEbbinghaus && wrongCount > 0 && onRetryWrong && (
          <button
            type="button"
            onClick={onRetryWrong}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 text-[15px] font-semibold text-white shadow-sm shadow-teal-600/20 transition active:scale-[0.98] hover:bg-teal-700"
          >
            <RotateCcw className="h-4 w-4" />
            重练本轮错题（{wrongCount}）
          </button>
        )}
        <button
          type="button"
          onClick={onBack}
          className="min-h-[48px] w-full rounded-2xl border border-slate-200 bg-white text-[15px] font-medium text-slate-700 transition active:scale-[0.98] dark:border-slate-700 dark:bg-[#17202A] dark:text-slate-200"
        >
          {isEbbinghaus ? '返回计划首页' : '返回'}
        </button>
      </div>
    </div>
  );
};
