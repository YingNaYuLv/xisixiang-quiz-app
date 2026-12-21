import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ClipboardCheck,
  ListOrdered,
  Minus,
  Plus,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ALL_QUESTIONS,
  CHAPTERS,
  TOTAL_COUNT,
  drawCustomQuestions,
  filterQuestions,
  getTypePools,
} from '../lib/questions';
import type { QuestionOrderMode, QuestionType } from '../types/quiz';

export const PracticePage: React.FC = () => {
  const { state, updateSettings, startSession, showToast } = useApp();
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [seqTypeFilter, setSeqTypeFilter] = useState<'all' | QuestionType>('all');

  const chapterCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const q of ALL_QUESTIONS) {
      map[q.chapter] = (map[q.chapter] ?? 0) + 1;
    }
    return map;
  }, []);

  const { singleIds: singlePool, multipleIds: multiplePool } = useMemo(
    () => getTypePools(chapterFilter),
    [chapterFilter],
  );
  const maxSingle = singlePool.length;
  const maxMultiple = multiplePool.length;

  const effectiveSingle = Math.min(state.settings.customDrawSingleCount, maxSingle);
  const effectiveMultiple = Math.min(
    state.settings.customDrawMultipleCount,
    maxMultiple,
  );
  const totalSelected = effectiveSingle + effectiveMultiple;
  const orderMode = state.settings.customDrawOrder;

  const seqPool = useMemo(
    () => filterQuestions(seqTypeFilter, chapterFilter),
    [seqTypeFilter, chapterFilter],
  );
  const seqPoolIds = useMemo(() => seqPool.map((q) => q.id), [seqPool]);

  const isDefaultAllSeqPool = seqTypeFilter === 'all' && chapterFilter === 'all';
  const savedCursor = Math.min(
    Math.max(0, state.stats.sequentialCursor),
    Math.max(0, TOTAL_COUNT - 1),
  );

  const setSingleCount = (raw: number) => {
    if (!Number.isFinite(raw)) return;
    const clamped = Math.max(0, Math.min(maxSingle, Math.round(raw)));
    updateSettings({ customDrawSingleCount: clamped });
  };

  const setMultipleCount = (raw: number) => {
    if (!Number.isFinite(raw)) return;
    const clamped = Math.max(0, Math.min(maxMultiple, Math.round(raw)));
    updateSettings({ customDrawMultipleCount: clamped });
  };

  const handleOrderChange = (mode: QuestionOrderMode) => {
    updateSettings({ customDrawOrder: mode });
  };

  const handleCustomLaunch = (mode: 'random' | 'mock') => {
    if (totalSelected === 0) {
      showToast('请至少选择 1 道单选题或多选题');
      return;
    }
    const draw = drawCustomQuestions({
      singleCount: effectiveSingle,
      multipleCount: effectiveMultiple,
      orderMode,
      chapterFilter,
    });
    if (draw.questionIds.length === 0) {
      showToast('当前筛选条件下没有可抽取的题目');
      return;
    }

    const prefix = chapterFilter === 'all' ? '' : `${chapterFilter} · `;
    const modeLabel = mode === 'mock' ? '模拟测验' : '随机刷题';
    startSession({
      mode,
      title: `${prefix}${modeLabel} (${draw.questionIds.length}题)`,
      questionIds: draw.questionIds,
      mockTimeStart: mode === 'mock' ? Date.now() : undefined,
    });
  };

  const handleSequentialStart = (fromStart: boolean) => {
    if (seqPoolIds.length === 0) {
      showToast('当前筛选条件下没有题目');
      return;
    }
    const startIndex = !fromStart && isDefaultAllSeqPool ? savedCursor : 0;
    startSession({
      mode: 'sequential',
      title:
        chapterFilter === 'all' ? '顺序刷题' : `${chapterFilter} · 顺序刷题`,
      questionIds: seqPoolIds,
      startIndex,
      updateSequentialCursor: isDefaultAllSeqPool,
      cursorPoolIds: isDefaultAllSeqPool ? seqPoolIds : undefined,
    });
  };

  return (
    <div className="safe-top safe-page-bottom mx-auto min-h-screen max-w-lg px-4 pt-4">
      <header className="mb-3.5">
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
          自由刷题
        </h1>
        <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">
          {chapterFilter === 'all'
            ? `全部题库共 ${TOTAL_COUNT} 题（单选 ${maxSingle} / 多选 ${maxMultiple}）`
            : `${chapterFilter}共 ${maxSingle + maxMultiple} 题（单选 ${maxSingle} / 多选 ${maxMultiple}）`}
        </p>
      </header>

      {/* Chapter Filter Scrollable Strip */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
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

      {/* Featured Card: Custom Single + Multiple Random Draw / Mock Exam */}
      <section className="card-surface mt-4 rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
              <Shuffle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-slate-900 dark:text-slate-100">
                随机抽题 / 模拟测验
              </h2>
              <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">
                分别自定义单选与多选题量，自动记住配置
              </p>
            </div>
          </div>

          <span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-1 text-[12px] font-bold text-teal-700 tabular-nums dark:bg-teal-950/60 dark:text-teal-300">
            共 {totalSelected} 题
          </span>
        </div>

        {/* Single Choice Count Control */}
        <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/75 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                单选题数量
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                单选（共 {maxSingle} 题）
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSingleCount(0)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setSingleCount(maxSingle)}
                className="rounded-lg border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 active:scale-95 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
              >
                拉满
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2.5">
            <button
              type="button"
              aria-label="减少单选题数量"
              disabled={effectiveSingle <= 0}
              onClick={() => setSingleCount(effectiveSingle - 1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition disabled:opacity-40 active:scale-95 dark:border-slate-700 dark:bg-[#17202A] dark:text-slate-200"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              type="number"
              inputMode="numeric"
              aria-label="单选题数量"
              min={0}
              max={maxSingle}
              value={effectiveSingle}
              onChange={(e) => {
                const v = e.target.value;
                if (v === '') {
                  setSingleCount(0);
                  return;
                }
                setSingleCount(Number(v));
              }}
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white text-center text-[17px] font-bold text-teal-700 tabular-nums outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-[#17202A] dark:text-teal-300"
            />
            <button
              type="button"
              aria-label="增加单选题数量"
              disabled={effectiveSingle >= maxSingle}
              onClick={() => setSingleCount(effectiveSingle + 1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition disabled:opacity-40 active:scale-95 dark:border-slate-700 dark:bg-[#17202A] dark:text-slate-200"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <input
            type="range"
            aria-label="单选题数量滑块"
            min={0}
            max={maxSingle}
            value={effectiveSingle}
            onChange={(e) => setSingleCount(Number(e.target.value))}
            className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-teal-600 dark:bg-slate-700 dark:accent-teal-400"
          />
        </div>

        {/* Multiple Choice Count Control */}
        <div className="mt-3 rounded-2xl border border-slate-100 bg-slate-50/75 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                多选题数量
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                多选（共 {maxMultiple} 题）
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMultipleCount(0)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setMultipleCount(maxMultiple)}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 active:scale-95 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                拉满
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2.5">
            <button
              type="button"
              aria-label="减少多选题数量"
              disabled={effectiveMultiple <= 0}
              onClick={() => setMultipleCount(effectiveMultiple - 1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition disabled:opacity-40 active:scale-95 dark:border-slate-700 dark:bg-[#17202A] dark:text-slate-200"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              type="number"
              inputMode="numeric"
              aria-label="多选题数量"
              min={0}
              max={maxMultiple}
              value={effectiveMultiple}
              onChange={(e) => {
                const v = e.target.value;
                if (v === '') {
                  setMultipleCount(0);
                  return;
                }
                setMultipleCount(Number(v));
              }}
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white text-center text-[17px] font-bold text-indigo-600 tabular-nums outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-[#17202A] dark:text-indigo-300"
            />
            <button
              type="button"
              aria-label="增加多选题数量"
              disabled={effectiveMultiple >= maxMultiple}
              onClick={() => setMultipleCount(effectiveMultiple + 1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition disabled:opacity-40 active:scale-95 dark:border-slate-700 dark:bg-[#17202A] dark:text-slate-200"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <input
            type="range"
            aria-label="多选题数量滑块"
            min={0}
            max={maxMultiple}
            value={effectiveMultiple}
            onChange={(e) => setMultipleCount(Number(e.target.value))}
            className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-indigo-600 dark:bg-slate-700 dark:accent-indigo-400"
          />
        </div>

        {/* Question Type Order Switch */}
        <div className="mt-3.5">
          <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
            题型排列方式
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800/80">
            {(
              [
                { value: 'single-first', label: '先单选后多选' },
                { value: 'mixed', label: '完全打乱混合' },
              ] as Array<{ value: QuestionOrderMode; label: string }>
            ).map((opt) => {
              const active = orderMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleOrderChange(opt.value)}
                  className={`min-h-[36px] rounded-xl text-[12px] font-medium transition ${
                    active
                      ? 'bg-white text-teal-600 shadow-sm dark:bg-[#17202A] dark:text-teal-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Total Summary / Zero Guard Warning */}
        {totalSelected > 0 ? (
          <div className="mt-3.5 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-[12px] text-slate-600 tabular-nums dark:bg-slate-800/60 dark:text-slate-300">
            <span>
              总题数：<strong className="text-slate-900 dark:text-white">{totalSelected}</strong> 题
            </span>
            <span className="text-slate-400 dark:text-slate-500">
              单选 {effectiveSingle} + 多选 {effectiveMultiple}
            </span>
          </div>
        ) : (
          <div className="mt-3.5 flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-medium text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            请至少选择 1 道单选题或多选题
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-4 flex gap-2.5">
          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => handleCustomLaunch('random')}
            className="min-h-[48px] flex-1 rounded-2xl bg-teal-600 text-[15px] font-semibold text-white shadow-sm shadow-teal-600/20 transition disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none active:scale-[0.98] hover:bg-teal-700 dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
          >
            开始刷题
          </button>
          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => handleCustomLaunch('mock')}
            className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-amber-500 px-4 text-[14px] font-semibold text-white transition disabled:bg-slate-300 disabled:text-slate-500 active:scale-[0.98] hover:bg-amber-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
          >
            <ClipboardCheck className="h-4 w-4" />
            模拟测验
          </button>
        </div>
      </section>

      {/* Secondary Card: Sequential Practice */}
      <section className="card-surface mt-3.5 rounded-3xl p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <ListOrdered className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold text-slate-900 dark:text-slate-100">
              顺序刷题
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-500 tabular-nums dark:text-slate-400">
              {isDefaultAllSeqPool
                ? `当前进度：第 ${savedCursor + 1} / ${TOTAL_COUNT} 题`
                : `共 ${seqPool.length} 题，按题库顺序作答`}
            </p>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
          {[
            { key: 'all' as const, label: `全部 (${maxSingle + maxMultiple})` },
            { key: 'single' as const, label: `单选 (${maxSingle})` },
            { key: 'multiple' as const, label: `多选 (${maxMultiple})` },
          ].map((item) => {
            const active = seqTypeFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSeqTypeFilter(item.key)}
                className={`min-h-[34px] rounded-lg text-[12px] font-medium tabular-nums transition ${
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

        <div className="mt-3.5 flex gap-2.5">
          <button
            type="button"
            onClick={() => handleSequentialStart(false)}
            className="min-h-[44px] flex-1 rounded-2xl border border-teal-200 bg-teal-50 text-[14px] font-semibold text-teal-700 transition active:scale-[0.98] dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
          >
            {isDefaultAllSeqPool && savedCursor > 0 ? '继续顺序刷题' : '开始顺序刷题'}
          </button>
          {isDefaultAllSeqPool && savedCursor > 0 && (
            <button
              type="button"
              onClick={() => handleSequentialStart(true)}
              className="flex min-h-[44px] items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[13px] font-medium text-slate-600 transition active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重头
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
