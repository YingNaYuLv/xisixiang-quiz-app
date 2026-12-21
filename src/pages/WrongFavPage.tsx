import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ChevronDown,
  ChevronUp,
  Play,
  Star,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QUESTION_MAP } from '../lib/questions';
import type { QuestionType, WrongRemovalPolicy } from '../types/quiz';

function formatRelativeTime(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins}分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  return `${days}天前`;
}

export const WrongFavPage: React.FC = () => {
  const {
    state,
    startSession,
    removeWrongItem,
    toggleFavorite,
    updateSettings,
    showToast,
  } = useApp();

  const [subTab, setSubTab] = useState<'wrong' | 'favorites'>('wrong');
  const [sortBy, setSortBy] = useState<'count' | 'recent'>('count');
  const [favFilter, setFavFilter] = useState<'all' | QuestionType>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const wrongItems = useMemo(() => {
    const arr = Object.values(state.wrongBook)
      .map((rec) => {
        const q = QUESTION_MAP.get(rec.questionId);
        return q ? { rec, question: q } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    arr.sort((a, b) => {
      if (sortBy === 'count') {
        return b.rec.wrongCount - a.rec.wrongCount || b.rec.lastWrongAt - a.rec.lastWrongAt;
      }
      return b.rec.lastWrongAt - a.rec.lastWrongAt;
    });
    return arr;
  }, [sortBy, state.wrongBook]);

  const favItems = useMemo(() => {
    return state.favorites
      .map((id) => QUESTION_MAP.get(id))
      .filter((q): q is NonNullable<typeof q> => {
        if (!q) return false;
        if (favFilter !== 'all' && q.type !== favFilter) return false;
        return true;
      });
  }, [favFilter, state.favorites]);

  const handleRetryAllWrong = () => {
    if (wrongItems.length === 0) {
      showToast('错题本当前为空');
      return;
    }
    startSession({
      mode: 'wrong',
      title: '错题本重练',
      questionIds: wrongItems.map((i) => i.question.id),
    });
  };

  const handleStartFavorites = () => {
    if (favItems.length === 0) {
      showToast('当前筛选下没有收藏题目');
      return;
    }
    startSession({
      mode: 'favorites',
      title: '收藏夹专项',
      questionIds: favItems.map((q) => q.id),
    });
  };

  const policies: Array<{ value: WrongRemovalPolicy; label: string }> = [
    { value: 'after1', label: '连对1次移出' },
    { value: 'after2', label: '连对2次移出' },
    { value: 'manual', label: '仅手动移出' },
  ];

  return (
    <div className="safe-top safe-page-bottom mx-auto min-h-screen max-w-lg px-4 pt-4">
      <header className="mb-4">
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
          错题与收藏
        </h1>
      </header>

      {/* Segmented Switch */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => {
            setSubTab('wrong');
            setExpandedId(null);
          }}
          className={`min-h-[40px] rounded-xl text-[14px] font-semibold tabular-nums transition ${
            subTab === 'wrong'
              ? 'bg-white text-rose-500 shadow-sm dark:bg-[#17202A] dark:text-rose-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          错题本 ({wrongItems.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab('favorites');
            setExpandedId(null);
          }}
          className={`min-h-[40px] rounded-xl text-[14px] font-semibold tabular-nums transition ${
            subTab === 'favorites'
              ? 'bg-white text-amber-500 shadow-sm dark:bg-[#17202A] dark:text-amber-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          收藏夹 ({state.favorites.length})
        </button>
      </div>

      {subTab === 'wrong' ? (
        <div className="mt-4">
          {/* Action Toolbar */}
          <div className="card-surface rounded-2xl p-3.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={wrongItems.length === 0}
                onClick={handleRetryAllWrong}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-500 text-[14px] font-semibold text-white transition disabled:bg-slate-200 disabled:text-slate-400 active:scale-[0.98] dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                全部错题重练
              </button>
              <button
                type="button"
                onClick={() => setSortBy((s) => (s === 'count' ? 'recent' : 'count'))}
                className="flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[12px] font-medium text-slate-600 active:scale-95 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
              >
                <ArrowDownUp className="h-3.5 w-3.5" />
                {sortBy === 'count' ? '错误次数' : '最近答错'}
              </button>
            </div>

            <div className="mt-3 flex items-center gap-1.5 overflow-x-auto">
              <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">
                移出策略：
              </span>
              {policies.map((p) => {
                const active = state.settings.wrongRemovalPolicy === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => updateSettings({ wrongRemovalPolicy: p.value })}
                    className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                        : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Wrong List */}
          {wrongItems.length === 0 ? (
            <div className="card-surface mt-4 rounded-3xl px-6 py-12 text-center">
              <p className="text-[15px] font-medium text-slate-600 dark:text-slate-300">
                暂无错题
              </p>
              <p className="mt-1 text-[12px] text-slate-400 dark:text-slate-500">
                在任意刷题模式中答错的题目会自动收录到这里
              </p>
            </div>
          ) : (
            <div className="mt-3.5 flex flex-col gap-3">
              {wrongItems.map(({ rec, question }) => {
                const expanded = expandedId === question.id;
                return (
                  <div key={question.id} className="card-surface overflow-hidden rounded-2xl">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandedId(expanded ? null : question.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setExpandedId(expanded ? null : question.id);
                      }}
                      className="p-4 active:bg-slate-50/70 dark:active:bg-slate-800/30"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            question.type === 'multiple'
                              ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                          }`}
                        >
                          {question.type === 'multiple' ? '多选' : '单选'}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          {question.chapter}
                        </span>
                        <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600 tabular-nums dark:bg-rose-950/60 dark:text-rose-300">
                          错 {rec.wrongCount} 次
                        </span>
                        <span className="ml-auto text-[11px] text-slate-400 dark:text-slate-500">
                          {formatRelativeTime(rec.lastWrongAt)}
                        </span>
                      </div>

                      <p className="mt-2 text-[14px] leading-relaxed text-slate-800 dark:text-slate-100">
                        {question.stem}
                      </p>

                      <div className="mt-2.5 flex items-center justify-between">
                        <span className="flex items-center gap-1 text-[12px] text-teal-600 dark:text-teal-400">
                          {expanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" /> 收起选项与答案
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" /> 查看选项与答案
                            </>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeWrongItem(question.id);
                          }}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          移出
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-[13px] dark:border-slate-800 dark:bg-slate-900/40">
                        <div className="flex flex-col gap-1.5">
                          {question.options.map((opt) => {
                            const isAns = question.answer.includes(opt.key);
                            return (
                              <div
                                key={opt.key}
                                className={`rounded-lg px-2.5 py-1.5 ${
                                  isAns
                                    ? 'bg-emerald-50 font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {opt.key}. {opt.text}
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-2.5 text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
                          正确答案：{question.answer.join('、')}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <div className="card-surface rounded-2xl p-3.5">
            <div className="flex items-center gap-2">
              {(['all', 'single', 'multiple'] as const).map((k) => {
                const active = favFilter === k;
                const label = k === 'all' ? '全部' : k === 'single' ? '单选' : '多选';
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFavFilter(k)}
                    className={`min-h-[34px] flex-1 rounded-xl border text-[12px] font-medium transition ${
                      active
                        ? 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={favItems.length === 0}
              onClick={handleStartFavorites}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 text-[14px] font-semibold text-white transition disabled:bg-slate-200 disabled:text-slate-400 active:scale-[0.98] dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              收藏夹专项刷题（{favItems.length}）
            </button>
          </div>

          {favItems.length === 0 ? (
            <div className="card-surface mt-4 rounded-3xl px-6 py-12 text-center">
              <p className="text-[15px] font-medium text-slate-600 dark:text-slate-300">
                暂无收藏题目
              </p>
              <p className="mt-1 text-[12px] text-slate-400 dark:text-slate-500">
                做题页右上角点击星标即可收藏重点题目
              </p>
            </div>
          ) : (
            <div className="mt-3.5 flex flex-col gap-3">
              {favItems.map((question) => {
                const expanded = expandedId === question.id;
                return (
                  <div key={question.id} className="card-surface overflow-hidden rounded-2xl">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandedId(expanded ? null : question.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setExpandedId(expanded ? null : question.id);
                      }}
                      className="p-4 active:bg-slate-50/70 dark:active:bg-slate-800/30"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            question.type === 'multiple'
                              ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                          }`}
                        >
                          {question.type === 'multiple' ? '多选' : '单选'}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          {question.chapter}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(question.id);
                          }}
                          aria-label="取消收藏"
                          className="ml-auto p-1 text-amber-500 active:scale-90"
                        >
                          <Star className="h-4 w-4 fill-current" />
                        </button>
                      </div>

                      <p className="mt-2 text-[14px] leading-relaxed text-slate-800 dark:text-slate-100">
                        {question.stem}
                      </p>

                      <span className="mt-2 inline-flex items-center gap-1 text-[12px] text-teal-600 dark:text-teal-400">
                        {expanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" /> 收起答案
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" /> 查看答案
                          </>
                        )}
                      </span>
                    </div>

                    {expanded && (
                      <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-[13px] dark:border-slate-800 dark:bg-slate-900/40">
                        <div className="flex flex-col gap-1.5">
                          {question.options.map((opt) => {
                            const isAns = question.answer.includes(opt.key);
                            return (
                              <div
                                key={opt.key}
                                className={`rounded-lg px-2.5 py-1.5 ${
                                  isAns
                                    ? 'bg-emerald-50 font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {opt.key}. {opt.text}
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-2.5 text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
                          正确答案：{question.answer.join('、')}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
