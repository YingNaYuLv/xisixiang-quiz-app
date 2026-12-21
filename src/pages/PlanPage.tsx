import React, { useMemo, useState } from 'react';
import {
  Flame,
  Moon,
  Play,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ALL_QUESTIONS } from '../lib/questions';
import {
  buildAheadReviewGroup,
  buildStudyGroup,
  getPlanSummary,
} from '../lib/ebbinghaus';

const DAILY_LIMIT_OPTIONS = [10, 20, 30, 50];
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

  const maxForecast = Math.max(
    1,
    ...summary.forecast7Days.map((d) => d.count),
  );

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
          title: '艾宾浩斯复习',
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

  const toggleCurveQuick = () => {
    const nextMode = state.settings.curveMode === 'standard' ? 'cram' : 'standard';
    updateSettings({ curveMode: nextMode });
    showToast(
      nextMode === 'cram'
        ? '已切换至「考前突击」压缩曲线'
        : '已切换至「标准艾宾浩斯」曲线',
    );
  };

  const ctaText =
    summary.dueCount > 0 || summary.todayNewRemaining > 0
      ? '开始今日学习'
      : summary.newCount > 0
        ? '今日达标 · 加练一组新题'
        : '全部已学 · 提前巩固复习';

  return (
    <div className="safe-top safe-page-bottom mx-auto min-h-screen max-w-lg px-4 pt-4">
      {/* Top Header */}
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
            习思想刷题
          </h1>
          <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">
            共 {summary.totalQuestions} 题 · 离线艾宾浩斯记忆计划
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleCurveQuick}
            className={`flex h-9 items-center gap-1 rounded-full border px-3 text-[12px] font-medium transition active:scale-95 ${
              state.settings.curveMode === 'cram'
                ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-300'
            }`}
          >
            {state.settings.curveMode === 'cram' ? (
              <>
                <Flame className="h-3.5 w-3.5" />
                突击模式
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                标准曲线
              </>
            )}
          </button>
          <button
            type="button"
            onClick={toggleThemeQuick}
            aria-label={isDark ? '切换浅色模式' : '切换深色模式'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition active:scale-95 dark:border-slate-700 dark:bg-[#17202A] dark:text-slate-300"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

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
              <span className="text-[13px] text-slate-400 dark:text-slate-500">
                / {state.settings.dailyNewLimit}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleStartStudy}
          className="mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 text-[16px] font-semibold text-white shadow-md shadow-teal-600/20 transition hover:bg-teal-700 active:scale-[0.98]"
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
          每组 {state.settings.groupSize} 题 · 每日新学 {state.settings.dailyNewLimit} 题 · 今日已新学 {summary.todayNewDone} 题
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

      {/* 7-Day Review Forecast Chart */}
      <section className="card-surface mt-4 rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
            未来 7 天待复习预报
          </h2>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {state.settings.curveMode === 'cram' ? '5分 → 4天' : '5分 → 15天'}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-7 items-end gap-2">
          {summary.forecast7Days.map((day) => {
            const heightPct = day.count === 0 ? 6 : Math.max(16, (day.count / maxForecast) * 100);
            return (
              <div key={day.dateKey} className="flex flex-col items-center">
                <span
                  className={`mb-1.5 text-[11px] font-semibold tabular-nums ${
                    day.isToday && day.count > 0
                      ? 'text-teal-600 dark:text-teal-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {day.count}
                </span>
                <div className="flex h-24 w-full items-end justify-center">
                  <div
                    className={`w-full max-w-[26px] rounded-t-lg transition-all duration-300 ${
                      day.count === 0
                        ? 'bg-slate-100 dark:bg-slate-800'
                        : day.isToday
                          ? 'bg-teal-500 dark:bg-teal-400'
                          : 'bg-teal-200 dark:bg-teal-800/80'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span
                  className={`mt-2 text-[11px] ${
                    day.isToday
                      ? 'font-semibold text-teal-600 dark:text-teal-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Config Bottom Sheet */}
      {configOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/45 backdrop-blur-[2px]"
          onClick={() => setConfigOpen(false)}
        >
          <div
            className="animate-sheet-up safe-bottom w-full rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-[#17202A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-slate-900 dark:text-slate-100">
                学习计划设置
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

            <div className="mt-5">
              <div className="text-[13px] font-medium text-slate-600 dark:text-slate-300">
                每日新学题量
              </div>
              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {DAILY_LIMIT_OPTIONS.map((num) => {
                  const active = state.settings.dailyNewLimit === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => updateSettings({ dailyNewLimit: num })}
                      className={`min-h-[42px] rounded-xl border text-[14px] font-medium tabular-nums transition ${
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

            <div className="mt-5">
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
                      className={`min-h-[42px] rounded-xl border text-[14px] font-medium tabular-nums transition ${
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
