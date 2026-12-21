import React, { useMemo, useState } from 'react';
import { ClipboardCheck, ListOrdered, RotateCcw, Shuffle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ALL_QUESTIONS,
  CHAPTERS,
  MULTIPLE_COUNT,
  SINGLE_COUNT,
  TOTAL_COUNT,
  filterQuestions,
  shuffleIds,
} from '../lib/questions';
import type { QuestionType } from '../types/quiz';

const MOCK_PRESETS = [20, 30, 50, 100];

export const PracticePage: React.FC = () => {
  const { state, startSession, showToast } = useApp();
  const [typeFilter, setTypeFilter] = useState<'all' | QuestionType>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [mockCount, setMockCount] = useState<number>(30);

  const chapterCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const q of ALL_QUESTIONS) {
      map[q.chapter] = (map[q.chapter] ?? 0) + 1;
    }
    return map;
  }, []);

  const pool = useMemo(
    () => filterQuestions(typeFilter, chapterFilter),
    [typeFilter, chapterFilter],
  );
  const poolIds = useMemo(() => pool.map((q) => q.id), [pool]);

  const isDefaultAllPool = typeFilter === 'all' && chapterFilter === 'all';
  const savedCursor = Math.min(
    Math.max(0, state.stats.sequentialCursor),
    Math.max(0, TOTAL_COUNT - 1),
  );

  const handleSequentialStart = (fromStart: boolean) => {
    if (poolIds.length === 0) {
      showToast('当前筛选条件下没有题目');
      return;
    }
    const startIndex = !fromStart && isDefaultAllPool ? savedCursor : 0;
    startSession({
      mode: 'sequential',
      title:
        chapterFilter === 'all' ? '顺序刷题' : `${chapterFilter} · 顺序刷题`,
      questionIds: poolIds,
      startIndex,
      updateSequentialCursor: isDefaultAllPool,
      cursorPoolIds: isDefaultAllPool ? poolIds : undefined,
    });
  };

  const handleRandomStart = () => {
    if (poolIds.length === 0) {
      showToast('当前筛选条件下没有题目');
      return;
    }
    startSession({
      mode: 'random',
      title:
        chapterFilter === 'all' ? '随机刷题' : `${chapterFilter} · 随机刷题`,
      questionIds: shuffleIds(poolIds),
    });
  };

  const handleMockStart = () => {
    if (poolIds.length === 0) {
      showToast('当前筛选条件下没有题目');
      return;
    }
    const count = Math.min(mockCount, poolIds.length);
    startSession({
      mode: 'mock',
      title: `模拟测验 (${count}题)`,
      questionIds: shuffleIds(poolIds).slice(0, count),
      mockTimeStart: Date.now(),
    });
  };

  return (
    <div className="safe-top safe-page-bottom mx-auto min-h-screen max-w-lg px-4 pt-4">
      <header className="mb-4">
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
          自由刷题
        </h1>
        <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">
          当前筛选共 {pool.length} 题，支持按题型与章节组合练习
        </p>
      </header>

      {/* Type filter segmented pills */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800/80">
        {[
          { key: 'all' as const, label: `全部 (${TOTAL_COUNT})` },
          { key: 'single' as const, label: `单选 (${SINGLE_COUNT})` },
          { key: 'multiple' as const, label: `多选 (${MULTIPLE_COUNT})` },
        ].map((item) => {
          const active = typeFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTypeFilter(item.key)}
              className={`min-h-[38px] rounded-xl text-[13px] font-medium tabular-nums transition ${
                active
                  ? 'bg-white text-teal-600 shadow-sm dark:bg-[#17202A] dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Chapter Filter Scrollable Strip */}
      <div className="no-scrollbar mt-3.5 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setChapterFilter('all')}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition ${
            chapterFilter === 'all'
              ? 'border-teal-500 bg-teal-600 text-white'
              : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-[#17202A] dark:text-slate-300'
          }`}
        >
          全部章节
        </button>
        {CHAPTERS.map((ch) => {
          const active = chapterFilter === ch;
          return (
            <button
              key={ch}
              type="button"
              onClick={() => setChapterFilter(ch)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition ${
                active
                  ? 'border-teal-500 bg-teal-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-[#17202A] dark:text-slate-300'
              }`}
            >
              {ch} ({chapterCounts[ch]})
            </button>
          );
        })}
      </div>

      {/* Sequential Practice Card */}
      <section className="card-surface mt-4 rounded-3xl p-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
            <ListOrdered className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold text-slate-900 dark:text-slate-100">
              顺序刷题
            </h2>
            <p className="mt-0.5 text-[13px] text-slate-500 tabular-nums dark:text-slate-400">
              {isDefaultAllPool
                ? `当前进度：第 ${savedCursor + 1} / ${TOTAL_COUNT} 题`
                : `共 ${pool.length} 道筛选题目，按题库顺序作答`}
            </p>
          </div>
        </div>
        <div className="mt-4 flex gap-2.5">
          <button
            type="button"
            onClick={() => handleSequentialStart(false)}
            className="min-h-[46px] flex-1 rounded-2xl bg-teal-600 text-[14px] font-semibold text-white transition active:scale-[0.98] hover:bg-teal-700"
          >
            {isDefaultAllPool && savedCursor > 0 ? '继续刷题' : '开始刷题'}
          </button>
          {isDefaultAllPool && savedCursor > 0 && (
            <button
              type="button"
              onClick={() => handleSequentialStart(true)}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-[13px] font-medium text-slate-600 transition active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重头
            </button>
          )}
        </div>
      </section>

      {/* Random Practice Card */}
      <section className="card-surface mt-3.5 rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3.5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <Shuffle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-slate-900 dark:text-slate-100">
                随机刷题
              </h2>
              <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
                打乱题序，打破位置记忆
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRandomStart}
            className="min-h-[42px] shrink-0 rounded-2xl bg-indigo-600 px-5 text-[14px] font-semibold text-white transition active:scale-[0.98] hover:bg-indigo-700"
          >
            开始
          </button>
        </div>
      </section>

      {/* Mock Exam Card */}
      <section className="card-surface mt-3.5 rounded-3xl p-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold text-slate-900 dark:text-slate-100">
              模拟测验
            </h2>
            <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
              随机抽取指定题量，结束后生成成绩报告
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-2">
          {MOCK_PRESETS.map((n) => {
            const active = mockCount === n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => setMockCount(n)}
                className={`min-h-[38px] rounded-xl border text-[13px] font-medium tabular-nums transition ${
                  active
                    ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300'
                }`}
              >
                {n} 题
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleMockStart}
          className="mt-3.5 min-h-[46px] w-full rounded-2xl bg-amber-500 text-[14px] font-semibold text-white transition active:scale-[0.98] hover:bg-amber-600"
        >
          开始模拟（{Math.min(mockCount, pool.length)} 题）
        </button>
      </section>
    </div>
  );
};
