import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Copy,
  Download,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ALL_QUESTIONS, TOTAL_COUNT } from '../lib/questions';
import {
  DEFAULT_EXAM_DATE,
  formatMonthDay,
  formatShortDateTime,
  getPlanSummary,
} from '../lib/ebbinghaus';
import { exportBackupJson } from '../lib/storage';
import { ConfirmModal } from '../components/ConfirmModal';
import type { ThemeMode, WrongRemovalPolicy } from '../types/quiz';

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

export const ProfilePage: React.FC = () => {
  const {
    state,
    updateSettings,
    clearStatsOnly,
    resetEbbinghausOnly,
    clearWrongBookOnly,
    clearFavoritesOnly,
    clearAll,
    importBackup,
    showToast,
  } = useApp();

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [backupMode, setBackupMode] = useState<'export' | 'import' | null>(null);
  const [backupText, setBackupText] = useState('');
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const accuracy =
    state.stats.totalAttempts > 0
      ? Math.round((state.stats.totalCorrect / state.stats.totalAttempts) * 100)
      : 0;

  const wrongCount = Object.keys(state.wrongBook).length;
  const favCount = state.favorites.length;
  const examMonthDay = formatMonthDay(state.settings.examDate);
  const cutoffLabel = formatShortDateTime(summary.examCutoffMs);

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

  const openExportModal = () => {
    const json = exportBackupJson(state);
    setBackupText(json);
    setBackupMode('export');
  };

  const handleDownloadBackup = () => {
    try {
      const blob = new Blob([backupText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `xisixiang-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('备份文件已触发下载');
    } catch {
      showToast('当前环境不支持直接下载，请点击复制 JSON');
    }
  };

  const handleCopyBackup = async () => {
    try {
      await navigator.clipboard.writeText(backupText);
      showToast('已复制备份 JSON 到剪贴板');
    } catch {
      showToast('复制失败，请长按文本框手动全选复制');
    }
  };

  const handleApplyImport = () => {
    setImportError('');
    try {
      importBackup(backupText.trim());
      setBackupMode(null);
      setBackupText('');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '导入失败');
    }
  };

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBackupText(String(reader.result ?? ''));
      setImportError('');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const cleanupActions: Array<{
    title: string;
    subtitle: string;
    danger?: boolean;
    confirm: PendingConfirm;
  }> = [
    {
      title: '清除刷题进度与统计记录',
      subtitle: '保留错题本、收藏夹与记忆曲线',
      confirm: {
        title: '清除刷题进度与统计？',
        description: '将重置总刷题次数、历史正确率和顺序刷题游标，错题本和收藏夹会被保留。',
        confirmLabel: '确认清除',
        onConfirm: clearStatsOnly,
      },
    },
    {
      title: '重置艾宾浩斯复习计划进度',
      subtitle: '全部题目重置为未学状态',
      confirm: {
        title: '重置复习计划进度？',
        description: '所有题目的记忆阶段与下次复习时间将被清空，恢复为“未学”状态。',
        confirmLabel: '确认重置',
        onConfirm: resetEbbinghausOnly,
      },
    },
    {
      title: '清空错题本',
      subtitle: `当前共 ${wrongCount} 道错题`,
      confirm: {
        title: '清空错题本？',
        description: '将删除错题本中的全部记录，此操作不可撤销。',
        confirmLabel: '确认清空',
        onConfirm: clearWrongBookOnly,
      },
    },
    {
      title: '清空收藏夹',
      subtitle: `当前共 ${favCount} 道收藏`,
      confirm: {
        title: '清空收藏夹？',
        description: '将取消所有题目的星标收藏，此操作不可撤销。',
        confirmLabel: '确认清空',
        onConfirm: clearFavoritesOnly,
      },
    },
    {
      title: '一键彻底清除所有记录',
      subtitle: '恢复初始状态（不可恢复）',
      danger: true,
      confirm: {
        title: '彻底清除所有记录？',
        description: '将清空全部刷题统计、艾宾浩斯计划、错题本和收藏夹，恢复到刚安装时的初始状态。',
        confirmLabel: '彻底清除',
        onConfirm: clearAll,
      },
    },
  ];

  return (
    <div className="safe-top safe-page-bottom mx-auto min-h-screen max-w-lg px-4 pt-4">
      <header className="mb-4">
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
          我的与设置
        </h1>
      </header>

      {/* Stats Card */}
      <section className="card-surface rounded-3xl p-5">
        <h2 className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
          学习统计
        </h2>
        <div className="mt-4 grid grid-cols-4 gap-2 text-center">
          <div>
            <div className="text-[20px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {state.stats.totalAttempts}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">刷题次</div>
          </div>
          <div>
            <div className="text-[20px] font-bold text-teal-600 tabular-nums dark:text-teal-400">
              {accuracy}%
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">正确率</div>
          </div>
          <div>
            <div className="text-[20px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {summary.masteredCount + summary.learningCount}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">已学题</div>
          </div>
          <div>
            <div className="text-[20px] font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
              {summary.masteredCount}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">已掌握</div>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-[12px] text-slate-500 tabular-nums dark:bg-slate-800/60 dark:text-slate-400">
          <span>题库总数 {TOTAL_COUNT} 题</span>
          <span>错题 {wrongCount} · 收藏 {favCount}</span>
        </div>
      </section>

      {/* Preferences Card */}
      <section className="card-surface mt-4 rounded-3xl p-5">
        <h2 className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
          偏好设置
        </h2>

        {/* Theme */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-[14px] text-slate-700 dark:text-slate-200">外观主题</span>
          <div className="flex rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">
            {(
              [
                { value: 'light', label: '浅色' },
                { value: 'dark', label: '深色' },
                { value: 'system', label: '系统' },
              ] as Array<{ value: ThemeMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateSettings({ theme: opt.value })}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition ${
                  state.settings.theme === opt.value
                    ? 'bg-white text-teal-600 shadow-sm dark:bg-[#17202A] dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Exam Date Setting */}
        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <label
              htmlFor="settings-exam-date"
              className="text-[14px] text-slate-700 dark:text-slate-200"
            >
              考试截止日期
            </label>
            <div className="flex items-center gap-2">
              {state.settings.examDate !== DEFAULT_EXAM_DATE && (
                <button
                  type="button"
                  onClick={() => updateSettings({ examDate: DEFAULT_EXAM_DATE })}
                  className="text-[11px] font-medium text-teal-600 dark:text-teal-400"
                >
                  恢复默认
                </button>
              )}
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 tabular-nums dark:bg-teal-950/60 dark:text-teal-300">
                {summary.daysRemaining > 0
                  ? `剩 ${summary.daysRemaining} 天`
                  : summary.daysRemaining === 0
                    ? '今天'
                    : '已过'}
              </span>
            </div>
          </div>
          <input
            id="settings-exam-date"
            type="date"
            value={state.settings.examDate}
            onChange={(e) => {
              if (e.target.value) {
                updateSettings({ examDate: e.target.value });
              }
            }}
            className="mt-2 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[14px] font-medium text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
          />

          <div className="mt-3 rounded-2xl border border-teal-200/70 bg-teal-50/60 p-3 dark:border-teal-800/60 dark:bg-teal-950/30">
            <div className="text-[12px] font-semibold text-teal-800 dark:text-teal-200">
              考前 6 阶短周期冲刺曲线
            </div>
            <div className="mt-0.5 text-[11px] text-teal-700/85 dark:text-teal-300/85">
              5分钟 → 30分钟 → 4小时 → 12小时 → 1天 → 2天（第 6 阶段答对即掌握）
            </div>
            <div className="mt-0.5 text-[11px] text-teal-700/75 dark:text-teal-300/75">
              考前截断兜底：最晚安排在 {cutoffLabel}
            </div>
          </div>
        </div>

        {/* Daily New Limit & Auto-Planning */}
        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[14px] text-slate-700 dark:text-slate-200">
                每日新学题量
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                {state.settings.autoDailyNewLimit
                  ? `按 ${examMonthDay} 考期自动规划`
                  : `手动设定（推荐 ${summary.recommendedDailyNewLimit} 题/天）`}
              </div>
            </div>
            {state.settings.autoDailyNewLimit ? (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                <Sparkles className="h-3 w-3" />
                自动规划
              </span>
            ) : (
              <button
                type="button"
                onClick={handleRestoreRecommended}
                className="flex shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700 active:scale-95 dark:bg-teal-950/60 dark:text-teal-300"
              >
                <RotateCcw className="h-3 w-3" />
                恢复系统最佳推荐
              </button>
            )}
          </div>

          <div className="mt-2.5 flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/70">
            <button
              type="button"
              aria-label="减少每日新学题量"
              onClick={() => handleManualDailyLimit(summary.effectiveDailyNewLimit - 5)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm active:scale-95 dark:bg-[#17202A] dark:text-slate-200"
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="text-[16px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {summary.effectiveDailyNewLimit}{' '}
              <span className="text-[12px] font-normal text-slate-400">题 / 天</span>
            </div>
            <button
              type="button"
              aria-label="增加每日新学题量"
              onClick={() => handleManualDailyLimit(summary.effectiveDailyNewLimit + 5)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm active:scale-95 dark:bg-[#17202A] dark:text-slate-200"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {[20, 40, 60, 80].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => handleManualDailyLimit(num)}
                className={`h-8 rounded-lg border text-[12px] font-medium tabular-nums ${
                  !state.settings.autoDailyNewLimit && state.settings.dailyNewLimit === num
                    ? 'border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {num}题
              </button>
            ))}
          </div>
        </div>

        {/* Group size */}
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
          <span className="text-[14px] text-slate-700 dark:text-slate-200">每组学习题量</span>
          <div className="flex gap-1.5">
            {[5, 10, 15, 20].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => updateSettings({ groupSize: num })}
                className={`h-8 min-w-[38px] rounded-lg border text-[12px] font-medium tabular-nums ${
                  state.settings.groupSize === num
                    ? 'border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>

        {/* Auto-next for single choice */}
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
          <div>
            <div className="text-[14px] text-slate-700 dark:text-slate-200">
              单选答对自动下一题
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500">
              短暂延迟后自动切换，复习模式仍可点“有点模糊”
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.settings.autoNextSingle}
            onClick={() =>
              updateSettings({ autoNextSingle: !state.settings.autoNextSingle })
            }
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              state.settings.autoNextSingle
                ? 'bg-teal-600'
                : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                state.settings.autoNextSingle ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Wrong Removal Strategy */}
        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="text-[14px] text-slate-700 dark:text-slate-200">错题本自动移出策略</div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                { value: 'after1', label: '连对 1 次' },
                { value: 'after2', label: '连对 2 次' },
                { value: 'manual', label: '仅手动移出' },
              ] as Array<{ value: WrongRemovalPolicy; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateSettings({ wrongRemovalPolicy: opt.value })}
                className={`min-h-[36px] rounded-xl border text-[12px] font-medium ${
                  state.settings.wrongRemovalPolicy === opt.value
                    ? 'border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Backup & Restore Card */}
      <section className="card-surface mt-4 rounded-3xl p-5">
        <h2 className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
          学习数据备份（JSON）
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={openExportModal}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 text-[13px] font-medium text-slate-700 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
          >
            <Download className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            导出备份
          </button>
          <button
            type="button"
            onClick={() => {
              setBackupText('');
              setImportError('');
              setBackupMode('import');
            }}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 text-[13px] font-medium text-slate-700 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
          >
            <Upload className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            导入恢复
          </button>
        </div>
      </section>

      {/* Data Cleanup Panel */}
      <section className="card-surface mt-4 overflow-hidden rounded-3xl">
        <div className="px-5 pb-2 pt-4">
          <h2 className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
            数据清理面板
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
            每项清理操作均有二次确认弹窗，防止误触
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {cleanupActions.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => setPendingConfirm(item.confirm)}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left transition active:bg-slate-50 dark:active:bg-slate-800/50"
            >
              <div className="flex items-center gap-3">
                {item.danger ? (
                  <Trash2 className="h-4 w-4 shrink-0 text-rose-500" />
                ) : (
                  <RotateCcw className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                )}
                <div>
                  <div
                    className={`text-[14px] font-medium ${
                      item.danger
                        ? 'text-rose-500 dark:text-rose-400'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500">
                    {item.subtitle}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
            </button>
          ))}
        </div>
      </section>

      <p className="mt-6 text-center text-[11px] text-slate-400 dark:text-slate-500">
        习思想刷题 v1.2.0 · 考前冲刺版 · 离线本地存储
      </p>

      {/* Secondary Confirmation Modal */}
      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        destructive
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          pendingConfirm?.onConfirm();
          setPendingConfirm(null);
        }}
      />

      {/* Export / Import Modal */}
      {backupMode && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/45 backdrop-blur-[2px]"
          onClick={() => setBackupMode(null)}
        >
          <div
            className="animate-sheet-up safe-bottom w-full rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-[#17202A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-slate-900 dark:text-slate-100">
                {backupMode === 'export' ? '导出学习数据' : '导入学习数据'}
              </h3>
              <button
                type="button"
                onClick={() => setBackupMode(null)}
                aria-label="关闭"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {backupMode === 'import' && (
              <div className="mt-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handlePickFile}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] w-full rounded-xl border border-dashed border-teal-400 bg-teal-50/60 text-[13px] font-medium text-teal-700 dark:bg-teal-950/40 dark:text-teal-300"
                >
                  选择本地 .json 备份文件
                </button>
              </div>
            )}

            <textarea
              value={backupText}
              readOnly={backupMode === 'export'}
              onChange={(e) => setBackupText(e.target.value)}
              placeholder={backupMode === 'import' ? '或者在此粘贴之前导出的 JSON 内容...' : ''}
              className="selectable-text mt-3 h-44 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200"
            />

            {importError && (
              <p className="mt-2 text-[12px] text-rose-500">{importError}</p>
            )}

            <div className="mt-4 flex gap-2.5">
              {backupMode === 'export' ? (
                <>
                  <button
                    type="button"
                    onClick={handleCopyBackup}
                    className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-teal-600 text-[14px] font-semibold text-white active:scale-[0.98]"
                  >
                    <Copy className="h-4 w-4" />
                    复制 JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 text-[14px] font-medium text-slate-700 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-4 w-4" />
                    下载文件
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!backupText.trim()}
                  onClick={handleApplyImport}
                  className="min-h-[46px] w-full rounded-2xl bg-teal-600 text-[14px] font-semibold text-white disabled:bg-slate-300 dark:disabled:bg-slate-700"
                >
                  验证并导入覆盖当前数据
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
