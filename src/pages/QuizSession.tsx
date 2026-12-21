import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  HelpCircle,
  Star,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ALL_QUESTIONS, QUESTION_MAP } from '../lib/questions';
import {
  MAX_STAGE,
  buildAheadReviewGroup,
  buildStudyGroup,
  formatIntervalLabel,
  formatShortDateTime,
  getExamCutoffMs,
  getMemoryRecord,
} from '../lib/ebbinghaus';
import type { ActiveSessionConfig, MemoryRecord } from '../types/quiz';
import { AnswerSheetDrawer, type SheetStatus } from '../components/AnswerSheetDrawer';
import { SessionSummary } from '../components/SessionSummary';
import { ConfirmModal } from '../components/ConfirmModal';

interface QueueItem {
  questionId: number;
  isRequeued: boolean;
}

interface AnswerState {
  selected: string[];
  submitted: boolean;
  isCorrect: boolean;
  isFuzzy: boolean;
  previousMemory?: MemoryRecord;
  updatedMemory?: MemoryRecord;
  fuzzyMemory?: MemoryRecord;
  removedFromWrong?: boolean;
  wrongStreakNow?: number;
}

function answersEqual(selected: string[], correct: string[]): boolean {
  if (selected.length !== correct.length) return false;
  const a = [...selected].sort();
  const b = [...correct].sort();
  return a.every((v, i) => v === b[i]);
}

interface QuizSessionProps {
  config: ActiveSessionConfig;
}

export const QuizSession: React.FC<QuizSessionProps> = ({ config }) => {
  const {
    state,
    recordAnswer,
    markFuzzy,
    toggleFavorite,
    closeSession,
    startSession,
    showToast,
  } = useApp();

  const [queue, setQueue] = useState<QueueItem[]>(() =>
    config.questionIds.map((id) => ({ questionId: id, isRequeued: false })),
  );
  const [currentIndex, setCurrentIndex] = useState<number>(() =>
    Math.min(config.startIndex ?? 0, Math.max(0, config.questionIds.length - 1)),
  );
  const [answers, setAnswers] = useState<Record<number, AnswerState>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const startedAtRef = useRef<number>(Date.now());
  const autoNextTimerRef = useRef<number | null>(null);

  const isEbbinghaus = config.mode === 'ebbinghaus';
  const currentItem = queue[currentIndex];
  const currentQuestion = currentItem ? QUESTION_MAP.get(currentItem.questionId) : undefined;
  const currentAnswer = answers[currentIndex];
  const isFav = currentQuestion ? state.favorites.includes(currentQuestion.id) : false;

  const clearAutoNextTimer = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearAutoNextTimer, [clearAutoNextTimer]);

  useEffect(() => {
    if (finished) return;
    const id = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [finished]);

  const goNext = useCallback(() => {
    clearAutoNextTimer();
    if (currentIndex + 1 < queue.length) {
      setCurrentIndex((i) => i + 1);
    } else {
      setElapsedSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
      setFinished(true);
    }
  }, [clearAutoNextTimer, currentIndex, queue.length]);

  const goPrev = useCallback(() => {
    clearAutoNextTimer();
    if (currentIndex > 0) {
      setCurrentIndex((i) => i - 1);
    }
  }, [clearAutoNextTimer, currentIndex]);

  const submitAnswer = useCallback(
    (selectedKeys: string[]) => {
      if (!currentQuestion || !currentItem || currentAnswer?.submitted) return;
      clearAutoNextTimer();

      const sortedSelected = [...selectedKeys].sort();
      const isCorrect = answersEqual(sortedSelected, currentQuestion.answer);

      const nextSequentialCursor =
        config.updateSequentialCursor && config.cursorPoolIds
          ? Math.min(currentIndex + 1, config.cursorPoolIds.length - 1)
          : undefined;

      const res = recordAnswer({
        questionId: currentQuestion.id,
        isCorrect,
        mode: config.mode,
        nextSequentialCursor,
        isRequeued: currentItem.isRequeued,
      });

      setAnswers((prev) => ({
        ...prev,
        [currentIndex]: {
          selected: sortedSelected,
          submitted: true,
          isCorrect,
          isFuzzy: false,
          previousMemory: res.previousMemory,
          updatedMemory: res.updatedMemory,
          removedFromWrong: res.removedFromWrong,
          wrongStreakNow: res.wrongStreakNow,
        },
      }));

      // In Ebbinghaus mode, wrong items are re-queued at the end until cleared
      if (isEbbinghaus && !isCorrect) {
        setQueue((prev) => [
          ...prev,
          { questionId: currentQuestion.id, isRequeued: true },
        ]);
      }

      // Optional auto-advance for single-choice correct answer
      if (
        currentQuestion.type === 'single' &&
        isCorrect &&
        state.settings.autoNextSingle
      ) {
        const delay = isEbbinghaus ? 1400 : 650;
        autoNextTimerRef.current = window.setTimeout(() => {
          goNext();
        }, delay);
      }
    },
    [
      clearAutoNextTimer,
      config.cursorPoolIds,
      config.mode,
      config.updateSequentialCursor,
      currentAnswer?.submitted,
      currentIndex,
      currentItem,
      currentQuestion,
      goNext,
      isEbbinghaus,
      recordAnswer,
      state.settings.autoNextSingle,
    ],
  );

  const handleOptionTap = (key: string) => {
    if (!currentQuestion || currentAnswer?.submitted) return;
    if (currentQuestion.type === 'single') {
      submitAnswer([key]);
      return;
    }

    // Multiple choice toggle
    const existing = currentAnswer?.selected ?? [];
    const next = existing.includes(key)
      ? existing.filter((k) => k !== key)
      : [...existing, key];
    setAnswers((prev) => ({
      ...prev,
      [currentIndex]: {
        selected: next,
        submitted: false,
        isCorrect: false,
        isFuzzy: false,
      },
    }));
  };

  const handleFuzzyClick = () => {
    if (
      !currentQuestion ||
      !currentAnswer?.submitted ||
      !currentAnswer.isCorrect ||
      currentAnswer.isFuzzy ||
      !currentAnswer.previousMemory
    ) {
      return;
    }
    clearAutoNextTimer();
    const adjusted = markFuzzy(currentQuestion.id, currentAnswer.previousMemory);
    setAnswers((prev) => ({
      ...prev,
      [currentIndex]: {
        ...prev[currentIndex],
        isFuzzy: true,
        fuzzyMemory: adjusted,
      },
    }));
    showToast('已标记有点模糊，将缩短复习间隔');
  };

  const handleRequestExit = () => {
    clearAutoNextTimer();
    const answeredCount = Object.values(answers).filter((a) => a.submitted).length;
    if (config.mode === 'mock' && !finished && answeredCount > 0 && answeredCount < queue.length) {
      setExitConfirmOpen(true);
      return;
    }
    closeSession();
  };

  const sheetStatuses: SheetStatus[] = useMemo(
    () =>
      queue.map((_, idx) => {
        const a = answers[idx];
        if (!a?.submitted) return 'unanswered';
        return a.isCorrect ? 'correct' : 'wrong';
      }),
    [answers, queue],
  );

  const summaryStats = useMemo(() => {
    const initialCount = config.questionIds.length;
    let firstCorrect = 0;
    let firstWrong = 0;
    let fuzzyCount = 0;
    let requeuedCount = 0;
    const wrongIds: number[] = [];

    queue.forEach((item, idx) => {
      const a = answers[idx];
      if (item.isRequeued) {
        requeuedCount += 1;
      } else if (a?.submitted) {
        if (a.isCorrect) firstCorrect += 1;
        else {
          firstWrong += 1;
          wrongIds.push(item.questionId);
        }
      }
      if (a?.isFuzzy) fuzzyCount += 1;
    });

    return {
      initialCount,
      firstCorrect,
      firstWrong,
      fuzzyCount,
      requeuedCount,
      wrongIds,
    };
  }, [answers, config.questionIds.length, queue]);

  if (finished) {
    return (
      <SessionSummary
        mode={config.mode}
        title={config.title}
        totalQuestions={summaryStats.initialCount}
        correctCount={summaryStats.firstCorrect}
        wrongCount={summaryStats.firstWrong}
        elapsedSeconds={elapsedSeconds}
        dueCount={config.initialDueIds?.length ?? 0}
        newCount={config.initialNewIds?.length ?? 0}
        fuzzyCount={summaryStats.fuzzyCount}
        requeuedCount={summaryStats.requeuedCount}
        onContinueNextGroup={
          isEbbinghaus
            ? () => {
                const group = buildStudyGroup(
                  ALL_QUESTIONS,
                  state.memoryMap,
                  state.dailyNew,
                  state.settings,
                  Date.now(),
                  false,
                );
                if (group.questionIds.length > 0) {
                  startSession({
                    mode: 'ebbinghaus',
                    title: '艾宾浩斯复习',
                    questionIds: group.questionIds,
                    initialDueIds: group.dueIds,
                    initialNewIds: group.newIds,
                  });
                  return;
                }
                const extraGroup = buildStudyGroup(
                  ALL_QUESTIONS,
                  state.memoryMap,
                  state.dailyNew,
                  state.settings,
                  Date.now(),
                  true,
                );
                if (extraGroup.questionIds.length > 0) {
                  startSession({
                    mode: 'ebbinghaus',
                    title: '加练新题',
                    questionIds: extraGroup.questionIds,
                    initialDueIds: extraGroup.dueIds,
                    initialNewIds: extraGroup.newIds,
                  });
                  return;
                }
                const ahead = buildAheadReviewGroup(
                  ALL_QUESTIONS,
                  state.memoryMap,
                  state.settings.groupSize,
                );
                if (ahead.length > 0) {
                  startSession({
                    mode: 'ebbinghaus',
                    title: '提前巩固复习',
                    questionIds: ahead,
                    initialDueIds: ahead,
                    initialNewIds: [],
                  });
                } else {
                  closeSession();
                }
              }
            : undefined
        }
        onRetryWrong={
          summaryStats.wrongIds.length > 0
            ? () => {
                startSession({
                  mode: 'wrong',
                  title: '本轮错题重练',
                  questionIds: summaryStats.wrongIds,
                });
              }
            : undefined
        }
        onBack={closeSession}
      />
    );
  }

  if (!currentQuestion || !currentItem) {
    return (
      <div className="safe-top flex min-h-screen flex-col items-center justify-center bg-[#F7F8FA] p-6 text-center dark:bg-[#0E141B]">
        <p className="text-[15px] text-slate-600 dark:text-slate-300">未找到可作答的题目</p>
        <button
          type="button"
          onClick={closeSession}
          className="mt-4 rounded-xl bg-teal-600 px-5 py-2.5 text-[14px] font-medium text-white"
        >
          返回
        </button>
      </div>
    );
  }

  const progressPct = ((currentIndex + 1) / queue.length) * 100;
  const isSubmitted = Boolean(currentAnswer?.submitted);
  const selectedList = currentAnswer?.selected ?? [];
  const isMulti = currentQuestion.type === 'multiple';
  const requeuedTotal = queue.length - config.questionIds.length;
  const preMem = getMemoryRecord(state.memoryMap, currentQuestion.id);

  const stageBadgeLabel = currentItem.isRequeued
    ? '本组复现'
    : preMem.status === 'new'
      ? '新题'
      : preMem.status === 'mastered'
        ? '已掌握'
        : `阶段 ${preMem.stage}`;

  const effectiveMemory = currentAnswer?.isFuzzy
    ? currentAnswer.fuzzyMemory
    : currentAnswer?.updatedMemory;

  const examCutoffMs = getExamCutoffMs(state.settings.examDate);
  const isCutoffClamped = Boolean(
    effectiveMemory &&
      effectiveMemory.lastReviewedAt < examCutoffMs &&
      effectiveMemory.nextReviewAt === examCutoffMs,
  );

  const isLastQuestion = currentIndex + 1 >= queue.length;

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FA] dark:bg-[#0E141B]">
      {/* Fixed Top Bar */}
      <header className="safe-top sticky top-0 z-20 border-b border-slate-200/70 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#141C24]/95">
        <div className="mx-auto flex h-13 max-w-lg items-center justify-between px-3">
          <button
            type="button"
            onClick={handleRequestExit}
            aria-label="返回"
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 active:bg-slate-100 dark:text-slate-200 dark:active:bg-slate-800"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          <div className="flex flex-col items-center">
            <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
              {config.title}
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
              {currentIndex + 1} / {queue.length}
              {requeuedTotal > 0 ? `（含复现 ${requeuedTotal}）` : ''}
            </span>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                clearAutoNextTimer();
                toggleFavorite(currentQuestion.id);
              }}
              aria-label={isFav ? '取消收藏' : '收藏本题'}
              className={`flex h-10 w-10 items-center justify-center rounded-full transition active:scale-90 ${
                isFav
                  ? 'text-amber-500'
                  : 'text-slate-400 hover:text-slate-600 dark:text-slate-500'
              }`}
            >
              <Star className={`h-5 w-5 ${isFav ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                clearAutoNextTimer();
                setSheetOpen(true);
              }}
              aria-label="答题卡"
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 active:bg-slate-100 dark:text-slate-300 dark:active:bg-slate-800"
            >
              <Grid2x2 className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Thin progress bar */}
        <div className="h-[3px] w-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full bg-teal-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="mx-auto w-full max-w-lg flex-1 overflow-y-auto px-4 pb-28 pt-4">
        {/* Question Metadata Chips */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
              isMulti
                ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
            }`}
          >
            {isMulti ? '多选题' : '单选题'}
          </span>
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {currentQuestion.chapter}
          </span>
          {isEbbinghaus && (
            <span
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                currentItem.isRequeued
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400'
              }`}
            >
              {stageBadgeLabel}
            </span>
          )}
          <span className="ml-auto text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
            #{currentQuestion.id}
          </span>
        </div>

        {/* Question Stem */}
        <div className="selectable-text text-[17px] font-medium leading-[1.65] text-slate-900 dark:text-slate-100">
          {currentQuestion.stem}
        </div>
        {isMulti && !isSubmitted && (
          <p className="mt-1.5 text-[12px] text-indigo-500/90 dark:text-indigo-400/90">
            提示：本题为多选题，请选择所有正确选项后点击底部“提交答案”
          </p>
        )}

        {/* Options */}
        <div className="mt-5 flex flex-col gap-3">
          {currentQuestion.options.map((opt) => {
            const isSelected = selectedList.includes(opt.key);
            const isCorrectOpt = currentQuestion.answer.includes(opt.key);

            let cardCls =
              'border-slate-200 bg-white text-slate-800 dark:border-slate-700/80 dark:bg-[#17202A] dark:text-slate-100';
            let badgeCls =
              'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300';
            let tagText = '';
            let tagCls = '';
            let statusIcon: React.ReactNode = null;

            if (!isSubmitted) {
              if (isSelected) {
                cardCls =
                  'border-teal-500 bg-teal-50/70 text-slate-900 dark:border-teal-400 dark:bg-teal-950/40 dark:text-slate-100';
                badgeCls =
                  'border-teal-500 bg-teal-500 text-white dark:border-teal-400 dark:bg-teal-500';
              }
            } else if (isMulti) {
              if (isSelected && isCorrectOpt) {
                cardCls =
                  'border-emerald-500 bg-emerald-50/90 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/45 dark:text-emerald-100';
                badgeCls = 'border-emerald-500 bg-emerald-500 text-white';
                tagText = '选对';
                tagCls = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-300';
                statusIcon = <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
              } else if (isSelected && !isCorrectOpt) {
                cardCls =
                  'border-rose-500 bg-rose-50/90 text-rose-950 dark:border-rose-500 dark:bg-rose-950/45 dark:text-rose-100';
                badgeCls = 'border-rose-500 bg-rose-500 text-white';
                tagText = '错选';
                tagCls = 'bg-rose-100 text-rose-600 dark:bg-rose-900/70 dark:text-rose-300';
                statusIcon = <X className="h-4 w-4 text-rose-500 dark:text-rose-400" />;
              } else if (!isSelected && isCorrectOpt) {
                cardCls =
                  'border-dashed border-2 border-amber-500 bg-amber-50/75 text-amber-950 dark:border-amber-400 dark:bg-amber-950/35 dark:text-amber-100';
                badgeCls =
                  'border-amber-500 bg-amber-100 text-amber-700 dark:border-amber-400 dark:bg-amber-900/60 dark:text-amber-300';
                tagText = '漏选';
                tagCls = 'bg-amber-100 text-amber-700 dark:bg-amber-900/70 dark:text-amber-300';
              } else {
                cardCls =
                  'border-slate-200/70 bg-white/60 text-slate-400 dark:border-slate-800 dark:bg-[#17202A]/50 dark:text-slate-500';
                badgeCls =
                  'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-500';
              }
            } else {
              // Single choice after submission
              if (isCorrectOpt) {
                cardCls =
                  'border-emerald-500 bg-emerald-50/90 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/45 dark:text-emerald-100';
                badgeCls = 'border-emerald-500 bg-emerald-500 text-white';
                statusIcon = <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
              } else if (isSelected && !isCorrectOpt) {
                cardCls =
                  'border-rose-500 bg-rose-50/90 text-rose-950 dark:border-rose-500 dark:bg-rose-950/45 dark:text-rose-100';
                badgeCls = 'border-rose-500 bg-rose-500 text-white';
                statusIcon = <X className="h-4 w-4 text-rose-500 dark:text-rose-400" />;
              } else {
                cardCls =
                  'border-slate-200/70 bg-white/60 text-slate-400 dark:border-slate-800 dark:bg-[#17202A]/50 dark:text-slate-500';
                badgeCls =
                  'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-500';
              }
            }

            return (
              <button
                key={opt.key}
                type="button"
                disabled={isSubmitted}
                onClick={() => handleOptionTap(opt.key)}
                className={`flex min-h-[54px] w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all ${
                  !isSubmitted ? 'active:scale-[0.99]' : ''
                } ${cardCls}`}
              >
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[13px] font-semibold ${badgeCls}`}
                >
                  {opt.key}
                </span>
                <span className="selectable-text flex-1 pt-0.5 text-[15px] leading-relaxed">
                  {opt.text}
                </span>
                {(tagText || statusIcon) && (
                  <div className="ml-1 mt-1 flex shrink-0 items-center gap-1">
                    {tagText && (
                      <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${tagCls}`}>
                        {tagText}
                      </span>
                    )}
                    {statusIcon}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Result Feedback Card */}
        {isSubmitted && currentAnswer && (
          <div
            className={`animate-fade-in mt-5 rounded-2xl border p-4 ${
              currentAnswer.isCorrect
                ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/30'
                : 'border-rose-200 bg-rose-50/70 dark:border-rose-800/70 dark:bg-rose-950/30'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div
                  className={`text-[15px] font-semibold ${
                    currentAnswer.isCorrect
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-300'
                  }`}
                >
                  {currentAnswer.isCorrect ? '回答正确' : '回答有误'}
                </div>
                <div className="mt-1 text-[13px] text-slate-700 dark:text-slate-200">
                  正确答案：
                  <span className="font-bold tracking-wider text-emerald-700 dark:text-emerald-400">
                    {currentQuestion.answer.join('、')}
                  </span>
                </div>
              </div>

              {/* Lightweight "有点模糊" button in Ebbinghaus mode */}
              {isEbbinghaus && currentAnswer.isCorrect && (
                <button
                  type="button"
                  onClick={handleFuzzyClick}
                  disabled={currentAnswer.isFuzzy}
                  className={`flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border px-3 text-[12px] font-medium transition active:scale-95 ${
                    currentAnswer.isFuzzy
                      ? 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-200'
                      : 'border-amber-300/80 bg-white text-amber-700 hover:bg-amber-50 dark:border-amber-700/80 dark:bg-[#17202A] dark:text-amber-300'
                  }`}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  {currentAnswer.isFuzzy ? '已标记模糊' : '有点模糊'}
                </button>
              )}
            </div>

            {isEbbinghaus && (
              <p className="mt-2.5 text-[12px] text-slate-600 dark:text-slate-300">
                {currentAnswer.isCorrect ? (
                  currentAnswer.isFuzzy && effectiveMemory ? (
                    <>
                      已保持在阶段 {effectiveMemory.stage}，
                      {isCutoffClamped ? (
                        <>
                          考前截断至{' '}
                          <span className="font-semibold text-amber-700 dark:text-amber-300">
                            {formatShortDateTime(effectiveMemory.nextReviewAt)}
                          </span>{' '}
                          巩固
                        </>
                      ) : (
                        <>
                          将在{' '}
                          <span className="font-semibold text-amber-700 dark:text-amber-300">
                            {formatIntervalLabel(effectiveMemory.nextReviewAt - effectiveMemory.lastReviewedAt)}
                          </span>{' '}
                          提前巩固
                        </>
                      )}
                    </>
                  ) : effectiveMemory ? (
                    <>
                      {effectiveMemory.status === 'mastered'
                        ? `恭喜！已达第 ${MAX_STAGE} 阶段，标记为已掌握`
                        : `已推进至阶段 ${effectiveMemory.stage} / ${MAX_STAGE}`}{' '}
                      ·{' '}
                      {isCutoffClamped ? (
                        <>
                          考前截断至{' '}
                          <span className="font-semibold">
                            {formatShortDateTime(effectiveMemory.nextReviewAt)}
                          </span>{' '}
                          复习
                        </>
                      ) : (
                        <>
                          <span className="font-semibold">
                            {formatIntervalLabel(effectiveMemory.nextReviewAt - effectiveMemory.lastReviewedAt)}
                          </span>
                          复习
                        </>
                      )}
                    </>
                  ) : null
                ) : (
                  '已自动收录错题本，记忆阶段回退至阶段 1，并已追加至本组末尾复现'
                )}
              </p>
            )}

            {config.mode === 'wrong' && currentAnswer.isCorrect && (
              <p className="mt-2.5 text-[12px] text-emerald-700 dark:text-emerald-300">
                {currentAnswer.removedFromWrong
                  ? '已达到移出条件，本题已自动移出错题本'
                  : state.settings.wrongRemovalPolicy === 'after2'
                    ? `当前连对 ${currentAnswer.wrongStreakNow ?? 1} / 2 次，再答对 1 次将自动移出`
                    : '当前设置为仅手动移出'}
              </p>
            )}

            {currentQuestion.explanation && (
              <div className="selectable-text mt-3 border-t border-slate-200/70 pt-2.5 text-[13px] leading-relaxed text-slate-600 dark:border-slate-700/70 dark:text-slate-300">
                解析：{currentQuestion.explanation}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Sticky Bottom Action Bar */}
      <footer className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#141C24]/95">
        <div className="mx-auto flex max-w-lg items-center gap-2.5 px-4 py-3">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={goPrev}
            className="flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[14px] font-medium text-slate-700 transition disabled:opacity-40 active:scale-95 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
          >
            <ChevronLeft className="h-4 w-4" />
            上一题
          </button>

          {isMulti && !isSubmitted ? (
            <button
              type="button"
              disabled={selectedList.length === 0}
              onClick={() => submitAnswer(selectedList)}
              className="min-h-[48px] flex-1 rounded-2xl bg-indigo-600 text-[15px] font-semibold text-white transition disabled:bg-slate-300 disabled:text-slate-500 active:scale-[0.98] dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
            >
              提交答案{selectedList.length > 0 ? `（已选 ${selectedList.length} 项）` : ''}
            </button>
          ) : (
            <button
              type="button"
              onClick={goNext}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-1 rounded-2xl bg-teal-600 text-[15px] font-semibold text-white transition active:scale-[0.98] hover:bg-teal-700"
            >
              {isLastQuestion
                ? isEbbinghaus
                  ? '完成本组'
                  : config.mode === 'mock'
                    ? '查看成绩'
                    : '完成练习'
                : '下一题'}
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </footer>

      <AnswerSheetDrawer
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        total={queue.length}
        currentIndex={currentIndex}
        statuses={sheetStatuses}
        requeuedFlags={queue.map((q) => q.isRequeued)}
        onJump={(idx) => {
          clearAutoNextTimer();
          setCurrentIndex(idx);
        }}
      />

      <ConfirmModal
        open={exitConfirmOpen}
        title="退出模拟测验？"
        description="当前测验尚未全部完成，退出后已作答的统计与错题仍会保留，但本轮成绩报告不会保存。"
        confirmLabel="确认退出"
        cancelLabel="继续作答"
        destructive
        onCancel={() => setExitConfirmOpen(false)}
        onConfirm={() => {
          setExitConfirmOpen(false);
          closeSession();
        }}
      />
    </div>
  );
};
