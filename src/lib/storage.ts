import type {
  AppState,
  MemoryRecord,
  QuizMode,
  UserSettings,
  WrongRecord,
} from '../types/quiz';
import {
  DEFAULT_EXAM_DATE,
  MAX_STAGE,
  applyCorrectAnswer,
  applyFuzzyAdjustment,
  applyWrongAnswer,
  clampReviewToExamCutoff,
  getExamCutoffMs,
  getLocalDateKey,
  getMemoryRecord,
  isValidDateKey,
} from './ebbinghaus';
import { MULTIPLE_COUNT, QUESTION_MAP, SINGLE_COUNT } from './questions';

export const STORAGE_KEY = 'xisixiang_quiz_state_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'system',
  examDate: DEFAULT_EXAM_DATE,
  autoDailyNewLimit: true,
  dailyNewLimit: 58,
  groupSize: 10,
  autoNextSingle: true,
  wrongRemovalPolicy: 'after2',
  customDrawSingleCount: 20,
  customDrawMultipleCount: 10,
  customDrawOrder: 'single-first',
};

export function createInitialState(now: number = Date.now()): AppState {
  return {
    version: 1,
    memoryMap: {},
    wrongBook: {},
    favorites: [],
    stats: {
      totalAttempts: 0,
      totalCorrect: 0,
      sequentialCursor: 0,
      lastStudiedAt: 0,
    },
    dailyNew: {
      date: getLocalDateKey(now),
      questionIds: [],
    },
    settings: { ...DEFAULT_SETTINGS },
  };
}

function normalizeState(raw: unknown, now: number = Date.now()): AppState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return null;

  const base = createInitialState(now);
  const rawSettings = (obj.settings ?? {}) as Record<string, unknown>;

  const examDate = isValidDateKey(rawSettings.examDate)
    ? rawSettings.examDate
    : DEFAULT_EXAM_DATE;

  const settings: UserSettings = {
    theme:
      rawSettings.theme === 'light' ||
      rawSettings.theme === 'dark' ||
      rawSettings.theme === 'system'
        ? rawSettings.theme
        : base.settings.theme,
    examDate,
    // Legacy v1 backups without autoDailyNewLimit smoothly enable auto-planning
    autoDailyNewLimit:
      typeof rawSettings.autoDailyNewLimit === 'boolean'
        ? rawSettings.autoDailyNewLimit
        : true,
    dailyNewLimit:
      typeof rawSettings.dailyNewLimit === 'number' && rawSettings.dailyNewLimit > 0
        ? Math.min(400, Math.round(rawSettings.dailyNewLimit))
        : base.settings.dailyNewLimit,
    groupSize:
      typeof rawSettings.groupSize === 'number' && rawSettings.groupSize > 0
        ? Math.min(50, Math.round(rawSettings.groupSize))
        : base.settings.groupSize,
    autoNextSingle:
      typeof rawSettings.autoNextSingle === 'boolean'
        ? rawSettings.autoNextSingle
        : base.settings.autoNextSingle,
    wrongRemovalPolicy:
      rawSettings.wrongRemovalPolicy === 'after1' ||
      rawSettings.wrongRemovalPolicy === 'after2' ||
      rawSettings.wrongRemovalPolicy === 'manual'
        ? rawSettings.wrongRemovalPolicy
        : base.settings.wrongRemovalPolicy,
    customDrawSingleCount:
      typeof rawSettings.customDrawSingleCount === 'number' &&
      Number.isFinite(rawSettings.customDrawSingleCount) &&
      rawSettings.customDrawSingleCount >= 0
        ? Math.min(SINGLE_COUNT, Math.round(rawSettings.customDrawSingleCount))
        : base.settings.customDrawSingleCount,
    customDrawMultipleCount:
      typeof rawSettings.customDrawMultipleCount === 'number' &&
      Number.isFinite(rawSettings.customDrawMultipleCount) &&
      rawSettings.customDrawMultipleCount >= 0
        ? Math.min(MULTIPLE_COUNT, Math.round(rawSettings.customDrawMultipleCount))
        : base.settings.customDrawMultipleCount,
    customDrawOrder:
      rawSettings.customDrawOrder === 'single-first' ||
      rawSettings.customDrawOrder === 'mixed'
        ? rawSettings.customDrawOrder
        : base.settings.customDrawOrder,
  };

  // Migrate memoryMap: clamp stages > 6 to stage 6 ('mastered') & clamp nextReviewAt to exam cutoff
  const memoryMap: Record<number, MemoryRecord> = {};
  if (obj.memoryMap && typeof obj.memoryMap === 'object') {
    for (const [key, val] of Object.entries(obj.memoryMap as Record<string, unknown>)) {
      const id = Number(key);
      if (!Number.isInteger(id) || !QUESTION_MAP.has(id) || !val || typeof val !== 'object') {
        continue;
      }
      const r = val as Record<string, unknown>;
      const rawStatus =
        r.status === 'new' || r.status === 'learning' || r.status === 'mastered'
          ? r.status
          : 'new';
      const rawStage = typeof r.stage === 'number' ? Math.max(0, Math.round(r.stage)) : 0;
      const clampedStage = Math.min(MAX_STAGE, rawStage);
      const status: MemoryRecord['status'] =
        rawStatus === 'new'
          ? 'new'
          : clampedStage >= MAX_STAGE || rawStatus === 'mastered'
            ? 'mastered'
            : 'learning';
      const rawNext = typeof r.nextReviewAt === 'number' ? r.nextReviewAt : 0;
      const nextReviewAt =
        status !== 'new' && rawNext > 0
          ? clampReviewToExamCutoff(rawNext, examDate, now).nextReviewAt
          : rawNext;

      memoryMap[id] = {
        questionId: id,
        status,
        stage: status === 'mastered' ? MAX_STAGE : clampedStage,
        nextReviewAt,
        reviewCount: typeof r.reviewCount === 'number' ? Math.max(0, r.reviewCount) : 0,
        lapseCount: typeof r.lapseCount === 'number' ? Math.max(0, r.lapseCount) : 0,
        lastReviewedAt: typeof r.lastReviewedAt === 'number' ? r.lastReviewedAt : 0,
      };
    }
  }

  const wrongBook: Record<number, WrongRecord> = {};
  if (obj.wrongBook && typeof obj.wrongBook === 'object') {
    for (const [key, val] of Object.entries(obj.wrongBook as Record<string, unknown>)) {
      const id = Number(key);
      if (!Number.isInteger(id) || !QUESTION_MAP.has(id) || !val || typeof val !== 'object') {
        continue;
      }
      const w = val as Record<string, unknown>;
      wrongBook[id] = {
        questionId: id,
        wrongCount: typeof w.wrongCount === 'number' ? Math.max(1, w.wrongCount) : 1,
        lastWrongAt: typeof w.lastWrongAt === 'number' ? w.lastWrongAt : now,
        consecutiveCorrect:
          typeof w.consecutiveCorrect === 'number' ? Math.max(0, w.consecutiveCorrect) : 0,
      };
    }
  }

  const favorites = Array.isArray(obj.favorites)
    ? Array.from(
        new Set(
          obj.favorites.filter(
            (id): id is number => typeof id === 'number' && QUESTION_MAP.has(id),
          ),
        ),
      )
    : [];

  const rawStats = (obj.stats ?? {}) as Record<string, unknown>;
  const stats = {
    totalAttempts:
      typeof rawStats.totalAttempts === 'number' ? Math.max(0, rawStats.totalAttempts) : 0,
    totalCorrect:
      typeof rawStats.totalCorrect === 'number' ? Math.max(0, rawStats.totalCorrect) : 0,
    sequentialCursor:
      typeof rawStats.sequentialCursor === 'number'
        ? Math.max(0, rawStats.sequentialCursor)
        : 0,
    lastStudiedAt:
      typeof rawStats.lastStudiedAt === 'number' ? Math.max(0, rawStats.lastStudiedAt) : 0,
  };

  const rawDaily = (obj.dailyNew ?? {}) as Record<string, unknown>;
  const dailyNew = {
    date: typeof rawDaily.date === 'string' ? rawDaily.date : getLocalDateKey(now),
    questionIds: Array.isArray(rawDaily.questionIds)
      ? Array.from(
          new Set(
            rawDaily.questionIds.filter(
              (id): id is number => typeof id === 'number' && QUESTION_MAP.has(id),
            ),
          ),
        )
      : [],
  };

  return {
    version: 1,
    memoryMap,
    wrongBook,
    favorites,
    stats,
    dailyNew,
    settings,
  };
}

export function loadState(now: number = Date.now()): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState(now);
    const parsed = JSON.parse(raw);
    return normalizeState(parsed, now) ?? createInitialState(now);
  } catch {
    return createInitialState(now);
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully on constrained webviews
  }
}

export interface AnswerUpdateResult {
  nextState: AppState;
  previousMemory?: MemoryRecord;
  updatedMemory?: MemoryRecord;
  wasClamped: boolean;
  removedFromWrong: boolean;
  wrongStreakNow: number;
}

export function recordAnswerInStore(
  state: AppState,
  params: {
    questionId: number;
    isCorrect: boolean;
    mode: QuizMode;
    now?: number;
    nextSequentialCursor?: number;
    isRequeued?: boolean;
  },
): AnswerUpdateResult {
  const { questionId, isCorrect, mode, nextSequentialCursor, isRequeued } = params;
  const now = params.now ?? Date.now();

  const nextStats = {
    totalAttempts: state.stats.totalAttempts + 1,
    totalCorrect: state.stats.totalCorrect + (isCorrect ? 1 : 0),
    sequentialCursor:
      typeof nextSequentialCursor === 'number'
        ? nextSequentialCursor
        : state.stats.sequentialCursor,
    lastStudiedAt: now,
  };

  const nextWrongBook = { ...state.wrongBook };
  let removedFromWrong = false;
  let wrongStreakNow = 0;

  if (!isCorrect) {
    const existing = nextWrongBook[questionId];
    nextWrongBook[questionId] = {
      questionId,
      wrongCount: existing ? existing.wrongCount + 1 : 1,
      lastWrongAt: now,
      consecutiveCorrect: 0,
    };
  } else if (mode === 'wrong' && nextWrongBook[questionId]) {
    const existing = nextWrongBook[questionId];
    const nextStreak = existing.consecutiveCorrect + 1;
    wrongStreakNow = nextStreak;
    const policy = state.settings.wrongRemovalPolicy;
    const threshold = policy === 'after1' ? 1 : policy === 'after2' ? 2 : Infinity;
    if (nextStreak >= threshold) {
      delete nextWrongBook[questionId];
      removedFromWrong = true;
    } else {
      nextWrongBook[questionId] = {
        ...existing,
        consecutiveCorrect: nextStreak,
      };
    }
  }

  let nextMemoryMap = state.memoryMap;
  let nextDailyNew = state.dailyNew;
  let previousMemory: MemoryRecord | undefined;
  let updatedMemory: MemoryRecord | undefined;
  let wasClamped = false;

  if (mode === 'ebbinghaus') {
    const examDate = state.settings.examDate;
    const cutoff = getExamCutoffMs(examDate);
    previousMemory = getMemoryRecord(state.memoryMap, questionId);
    const todayKey = getLocalDateKey(now);
    const currentDailyIds =
      state.dailyNew.date === todayKey ? state.dailyNew.questionIds : [];

    if (previousMemory.status === 'new' && !currentDailyIds.includes(questionId)) {
      nextDailyNew = {
        date: todayKey,
        questionIds: [...currentDailyIds, questionId],
      };
    }

    if (isRequeued && isCorrect) {
      const interval = applyCorrectAnswer(
        { ...previousMemory, stage: 0 },
        examDate,
        now,
      );
      updatedMemory = {
        ...interval,
        lapseCount: previousMemory.lapseCount,
        reviewCount: previousMemory.reviewCount + 1,
      };
    } else if (isCorrect) {
      updatedMemory = applyCorrectAnswer(previousMemory, examDate, now);
    } else {
      updatedMemory = applyWrongAnswer(previousMemory, examDate, now);
    }

    wasClamped = now < cutoff && updatedMemory.nextReviewAt === cutoff;

    nextMemoryMap = {
      ...state.memoryMap,
      [questionId]: updatedMemory,
    };
  }

  return {
    nextState: {
      ...state,
      memoryMap: nextMemoryMap,
      wrongBook: nextWrongBook,
      stats: nextStats,
      dailyNew: nextDailyNew,
    },
    previousMemory,
    updatedMemory,
    wasClamped,
    removedFromWrong,
    wrongStreakNow,
  };
}

export function markFuzzyInStore(
  state: AppState,
  questionId: number,
  previousRecord: MemoryRecord,
  now: number = Date.now(),
): { nextState: AppState; adjustedRecord: MemoryRecord } {
  const currentRecord = getMemoryRecord(state.memoryMap, questionId);
  const adjustedRecord = applyFuzzyAdjustment(
    previousRecord,
    currentRecord,
    state.settings.examDate,
    now,
  );
  return {
    nextState: {
      ...state,
      memoryMap: {
        ...state.memoryMap,
        [questionId]: adjustedRecord,
      },
    },
    adjustedRecord,
  };
}

export function toggleFavoriteInStore(state: AppState, questionId: number): AppState {
  const exists = state.favorites.includes(questionId);
  return {
    ...state,
    favorites: exists
      ? state.favorites.filter((id) => id !== questionId)
      : [questionId, ...state.favorites],
  };
}

export function removeWrongItemInStore(state: AppState, questionId: number): AppState {
  if (!state.wrongBook[questionId]) return state;
  const next = { ...state.wrongBook };
  delete next[questionId];
  return {
    ...state,
    wrongBook: next,
  };
}

/** 1. 清除刷题进度与统计记录（保留错题本和收藏夹） */
export function clearPracticeProgressAndStats(state: AppState): AppState {
  return {
    ...state,
    stats: {
      totalAttempts: 0,
      totalCorrect: 0,
      sequentialCursor: 0,
      lastStudiedAt: 0,
    },
  };
}

/** 2. 重置艾宾浩斯复习计划进度 */
export function resetEbbinghausProgress(state: AppState, now: number = Date.now()): AppState {
  return {
    ...state,
    memoryMap: {},
    dailyNew: {
      date: getLocalDateKey(now),
      questionIds: [],
    },
  };
}

/** 3. 清空错题本 */
export function clearWrongBook(state: AppState): AppState {
  return {
    ...state,
    wrongBook: {},
  };
}

/** 4. 清空收藏夹 */
export function clearFavorites(state: AppState): AppState {
  return {
    ...state,
    favorites: [],
  };
}

/** 5. 一键彻底清除所有记录（恢复初始状态） */
export function clearAllRecords(state: AppState, now: number = Date.now()): AppState {
  return {
    ...createInitialState(now),
    settings: {
      ...state.settings,
    },
  };
}

export function exportBackupJson(state: AppState): string {
  return JSON.stringify(
    {
      app: 'xisixiang-quiz-app',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2,
  );
}

export function parseAndValidateBackupJson(jsonStr: string, now: number = Date.now()): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('JSON 格式不正确，请检查粘贴或选择的文件内容');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件内容无效');
  }

  const wrapper = parsed as Record<string, unknown>;
  const candidate = wrapper.data && typeof wrapper.data === 'object' ? wrapper.data : wrapper;
  const normalized = normalizeState(candidate, now);
  if (!normalized) {
    throw new Error('备份数据结构不兼容，请确保来自本应用的导出文件');
  }
  return normalized;
}
