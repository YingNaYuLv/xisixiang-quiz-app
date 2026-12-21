import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Minus,
  Moon,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ALL_QUESTIONS } from '../lib/questions';
import {
  DEFAULT_EXAM_DATE,
  buildAheadReviewGroup,
  buildStudyGroup,
  formatMonthDay,
  formatShortDateTime,
  formatSlashDate,
  getPlanSummary,
} from '../lib/ebbinghaus';

const DAILY_LIMIT_PRESETS = [20, 40, 60, 80];
const GROUP_SIZE_OPTIONS = [5, 10, 15, 20];

export const PlanPage: React.FC = () => {
  const { state, isDark, updateSettings, startSession, showToast } = useApp();
  const [configOpen, setConfigOpen] = useState(false);

  const summary = useMemo(
    () =>
      getPlanSummary(
        ALL_QUESTIONS,
        state.memoryMap,
        state.dailyNew,
        state.settings,
      ),
    [state.memoryMap, state.dailyNew, state.settings],
  );

  const maxForecast = Math.max(1, ...summary.forecastDays.map((d) => d.count));
  const examMonthDay = formatMonthDay(state.settings.examDate);
  const cutoffLabel = formatShortDateTime(summary.examCutoffMs);

  const masteredPct =
    summary.totalQuestions > 0
      ? (summary.masteredCount / summary.totalQuestions) * 100
      : 0;
  const learningPct =
    summary.totalQuestions > 0
      ? (summary.learningCount / summary.totalQuestions) * 100
      : 0;

  const handleStartStudy = () => {
    const hasScheduled = summary.dueCount > 0 || summary.todayNewRemaining > 0;
    if (hasScheduled) {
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
          title: '考前冲刺复习',
          questionIds: group.questionIds,
          initialDueIds: group.dueIds,
          initialNewIds: group.newIds,
        });
        return;
      }
    }

    if (summary.newCount > 0) {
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
    }

    const aheadIds = buildAheadReviewGroup(
      ALL_QUESTIONS,
      state.memoryMap,
      state.settings.groupSize,
    );
    if (aheadIds.length === 0) {
      showToast('题库为空，请检查题库数据');
      return;
    }
    startSession({
      mode: 'ebbinghaus',
      title: '提前巩固复习',
      questionIds: aheadIds,
      initialDueIds: aheadIds,
      initialNewIds: [],
    });
  };

  const toggleThemeQuick = () => {
    updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  const handleManualDailyLimit = (nextValue: number) => {
    const clamped = Math.max(1, Math.min(400, Math.round(nextValue)));
    updateSettings({
      autoDailyNewLimit: false,
      dailyNewLimit: clamped,
    });
  };

  const handleRestoreRecommended = () => {
    updateSettings({
      autoDailyNewLimit: true,
      dailyNewLimit: Math.max(1, summary.recommendedDailyNewLimit || 1),
    });
    showToast(`已恢复系统最佳推荐（每日 ${summary.recommendedDailyNewLimit} 题）`);
  };

  const countdownHeadline =
    summary.daysRemaining > 0
      ? `距 ${examMonthDay} 考试还有`
      : summary.daysRemaining === 0
        ? `${examMonthDay} 今天考试`
        : `${examMonthDay} 考试日期已过`;

  const ctaText =
    summary.dueCount > 0 || summary.todayNewRemaining > 0
      ? '开始今日学习'
      : summary.newCount > 0
        ? '今日达标 · 加练一组新题'
        : '全部已学 · 提前巩固复习';

  const lastForecastLabel = formatSlashDate(state.settings.examDate);

  return (
    <div className="safe-top safe-page-bottom mx-auto min-h-screen max-w-lg px-4 pt-4">
      {/* Top Header */}
      <header className="mb-3.5 flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
            习思想刷题
          </h1>
          <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">
            共 {summary.totalQuestions} 题 · 考前 6 阶冲刺计划
          </p>
        </div>

        <button
          type="button"
          onClick={toggleThemeQuick}
          aria-label={isDark ? '切换浅色模式' : '切换深色模式'}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition active:scale-95 dark:border-slate-700 dark:bg-[#17202A] dark:text-slate-300"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      {/* Exam Countdown Banner */}
      <button
        type="button"
        onClick={() => setConfigOpen(true)}
        className="mb-4 flex w-full items-center justify-between rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-3 text-left text-white shadow-sm shadow-teal-600/15 transition active:scale-[0.99] dark:border-teal-700/60 dark:from-teal-700 dark:to-emerald-800"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[13px] font-medium text-teal-50">
              {countdownHeadline}
            </div>
            <div className="mt-0.5 text-[11px] text-teal-100/85">
              6阶短周期 · 复习截断至 {cutoffLabel}
            </div>
          </div>
        </div>

        {summary.daysRemaining > 0 ? (
          <div className="flex items-baseline gap-1 pl-2">
            <span className="text-[30px] font-bold leading-none tabular-nums">
              {summary.daysRemaining}
            </span>
            <span className="text-[12px] font-medium text-teal-100">天</span>
          </div>
        ) : (
          <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold">
            {summary.daysRemaining === 0 ? '冲刺' : '调整'}
          </span>
        )}
      </button>

      {/* Hero Summary Card */}
      <section className="card-surface overflow-hidden rounded-3xl p-5">
        <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800">
          <div className="pr-4">
            <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
              今日待复习
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-[38px] font-bold leading-none tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                {summary.dueCount}
              </span>
              <span className="text-[13px] text-slate-400 dark:text-slate-500">题</span>
            </div>
          </div>

          <div className="pl-5">
            <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
              今日待新学
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-[38px] font-bold leading-none tracking-tight text-teal-600 tabular-nums dark:text-teal-400">
                {summary.todayNewRemaining}
              </span>
              <span className="text-[13px] text-slate-400 tabular-nums dark:text-slate-500">
                / {summary.effectiveDailyNewLimit}
              </span>
            </div>
          </div>
        </div>

        {/* Auto-plan status pill */}
        <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] dark:bg-slate-800/60">
          {state.settings.autoDailyNewLimit ? (
            <span className="flex items-center gap-1.5 font-medium text-teal-700 dark:text-teal-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              按 {examMonthDay} 考期自动规划
            </span>
          ) : (
            <span className="font-medium text-slate-600 dark:text-slate-300">
              手动每日 {state.settings.dailyNewLimit} 题（推荐 {summary.recommendedDailyNewLimit}）
            </span>
          )}
          <span className="shrink-0 text-slate-400 dark:text-slate-500">
            {summary.isBufferPhase ? '最后2天均分' : '预留2天纯复习'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleStartStudy}
          className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 text-[16px] font-semibold text-white shadow-md shadow-teal-600/20 transition hover:bg-teal-700 active:scale-[0.98]"
        >
          <Play className="h-4 w-4 fill-current" />
          {ctaText}
        </button>

        <button
          type="button"
          onClick={() => setConfigOpen(true)}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-[12px] font-medium text-slate-500 transition hover:text-teal-600 active:scale-[0.99] dark:text-slate-400 dark:hover:text-teal-400"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          每组 {state.settings.groupSize} 题 · 今日已新学 {summary.todayNewDone} 题 · 点击调整计划
        </button>
      </section>

      {/* Overall Mastery Progress Card */}
      <section className="card-surface mt-4 rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
            总体掌握进度
          </h2>
          <span className="text-[13px] font-semibold text-teal-600 tabular-nums dark:text-teal-400">
            已掌握 {summary.masteryPercent}%
          </span>
        </div>

        <div className="mt-3.5 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          {masteredPct > 0 && (
            <div
              className="h-full bg-teal-500 transition-all duration-300"
              style={{ width: `${masteredPct}%` }}
            />
          )}
          {learningPct > 0 && (
            <div
              className="h-full bg-amber-400 transition-all duration-300"
              style={{ width: `${learningPct}%` }}
            />
          )}
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-teal-50/70 py-2.5 dark:bg-teal-950/30">
            <div className="text-[16px] font-bold text-teal-700 tabular-nums dark:text-teal-300">
              {summary.masteredCount}
            </div>
            <div className="mt-0.5 text-[11px] text-teal-700/75 dark:text-teal-300/75">
              已掌握
            </div>
          </div>
          <div className="rounded-xl bg-amber-50/80 py-2.5 dark:bg-amber-950/30">
            <div className="text-[16px] font-bold text-amber-600 tabular-nums dark:text-amber-300">
              {summary.learningCount}
            </div>
            <div className="mt-0.5 text-[11px] text-amber-700/75 dark:text-amber-300/75">
              学习中
            </div>
          </div>
          <div className="rounded-xl bg-slate-100/90 py-2.5 dark:bg-slate-800/70">
            <div className="text-[16px] font-bold text-slate-600 tabular-nums dark:text-slate-300">
              {summary.newCount}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              未学
            </div>
          </div>
        </div>
      </section>

      {/* Exam-Window Review Forecast Chart */}
      <section className="card-surface mt-4 rounded-3xl p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
              考前待复习预报
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
              5分 → 30分 → 4时 → 12时 → 1天 → 2天
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            今日 → {lastForecastLabel}
          </span>
        </div>

        <div className="no-scrollbar mt-5 overflow-x-auto pb-1">
          <div
            className="grid items-end gap-1"
            style={{
              gridTemplateColumns: `repeat(${summary.forecastDays.length}, minmax(0, 1fr))`,
              minWidth: summary.forecastDays.length > 10 ? `${summary.forecastDays.length * 36}px` : undefined,
            }}
          >
            {summary.forecastDays.map((day) => {
              const heightPct =
                day.count === 0 ? 6 : Math.max(16, (day.count / maxForecast) * 100);
              return (
                <div key={day.dateKey} className="flex flex-col items-center">
                  <span
                    className={`mb-1 text-[10px] font-semibold tabular-nums ${
                      day.isToday && day.count > 0
                        ? 'text-teal-600 dark:text-teal-400'
                        : day.isExamDay
                          ? 'text-rose-500 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {day.count}
                  </span>
                  <div className="flex h-24 w-full items-end justify-center">
                    <div
                      className={`w-full max-w-[22px] rounded-t-md transition-all duration-300 ${
                        day.count === 0
                          ? day.isExamDay
                            ? 'bg-rose-100 dark:bg-rose-950/50'
                            : 'bg-slate-100 dark:bg-slate-800'
                          : day.isExamDay
                            ? 'bg-rose-500 dark:bg-rose-400'
                            : day.isToday
                              ? 'bg-teal-500 dark:bg-teal-400'
                              : 'bg-teal-200 dark:bg-teal-800/80'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`mt-1.5 text-[10px] leading-tight tabular-nums ${
                      day.isExamDay
                        ? 'font-bold text-rose-500 dark:text-rose-400'
                        : day.isToday
                          ? 'font-semibold text-teal-600 dark:text-teal-400'
                          : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {day.label}
                  </span>
                  {day.isExamDay ? (
                    <span className="mt-0.5 rounded bg-rose-50 px-1 text-[9px] font-semibold text-rose-500 dark:bg-rose-950/60 dark:text-rose-300">
                      考
                    </span>
                  ) : (
                    <span className="mt-0.5 h-[13px]" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Plan Config Bottom Sheet */}
      {configOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/45 backdrop-blur-[2px]"
          onClick={() => setConfigOpen(false)}
        >
          <div
            className="animate-sheet-up safe-bottom max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-[#17202A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-slate-900 dark:text-slate-100">
                考前冲刺计划设置
              </h3>
              <button
                type="button"
                onClick={() => setConfigOpen(false)}
                aria-label="关闭"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Exam Date Picker */}
            <div className="mt-5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="plan-exam-date"
                  className="text-[13px] font-medium text-slate-600 dark:text-slate-300"
                >
                  考试日期
                </label>
                {state.settings.examDate !== DEFAULT_EXAM_DATE && (
                  <button
                    type="button"
                    onClick={() => updateSettings({ examDate: DEFAULT_EXAM_DATE })}
                    className="flex items-center gap-1 text-[11px] font-medium text-teal-600 dark:text-teal-400"
                  >
                    <RotateCcw className="h-3 w-3" />
                    恢复 2026-12-29
                  </button>
                )}
              </div>
              <input
                id="plan-exam-date"
                type="date"
                value={state.settings.examDate}
                onChange={(e) => {
                  if (e.target.value) {
                    updateSettings({ examDate: e.target.value });
                  }
                }}
                className="mt-2 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-[14px] font-medium text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
              />
              <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                复习最晚截断至考前一天 22:00（{cutoffLabel}），避免排到考后
              </p>
            </div>

            {/* Daily New Limit */}
            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300">
                  每日新学题量
                </span>
                {state.settings.autoDailyNewLimit ? (
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                    已按考期自动规划
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleRestoreRecommended}
                    className="flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700 active:scale-95 dark:bg-teal-950/60 dark:text-teal-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                    恢复系统最佳推荐（{summary.recommendedDailyNewLimit}题）
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/70">
                <button
                  type="button"
                  aria-label="减少每日新学题量"
                  onClick={() => handleManualDailyLimit(summary.effectiveDailyNewLimit - 5)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-700 shadow-sm active:scale-95 dark:bg-[#17202A] dark:text-slate-200"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="text-center">
                  <div className="text-[20px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {summary.effectiveDailyNewLimit}{' '}
                    <span className="text-[12px] font-normal text-slate-400">题/天</span>
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500">
                    系统最佳推荐：{summary.recommendedDailyNewLimit} 题/天
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="增加每日新学题量"
                  onClick={() => handleManualDailyLimit(summary.effectiveDailyNewLimit + 5)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-700 shadow-sm active:scale-95 dark:bg-[#17202A] dark:text-slate-200"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {DAILY_LIMIT_PRESETS.map((num) => {
                  const active =
                    !state.settings.autoDailyNewLimit && state.settings.dailyNewLimit === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handleManualDailyLimit(num)}
                      className={`min-h-[38px] rounded-xl border text-[13px] font-medium tabular-nums transition ${
                        active
                          ? 'border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300'
                      }`}
                    >
                      {num} 题
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Group Size */}
            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="text-[13px] font-medium text-slate-600 dark:text-slate-300">
                每组学习题量
              </div>
              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {GROUP_SIZE_OPTIONS.map((num) => {
                  const active = state.settings.groupSize === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => updateSettings({ groupSize: num })}
                      className={`min-h-[40px] rounded-xl border text-[13px] font-medium tabular-nums transition ${
                        active
                          ? 'border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300'
                      }`}
                    >
                      {num} 题
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfigOpen(false)}
              className="mt-6 min-h-[48px] w-full rounded-2xl bg-teal-600 text-[15px] font-semibold text-white active:scale-[0.98]"
            >
              完成
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
