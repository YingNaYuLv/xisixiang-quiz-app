import type {
  CurveMode,
  DailyNewTracker,
  MemoryRecord,
  Question,
  UserSettings,
} from '../types/quiz';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Stage 1..8 review intervals in milliseconds.
 * Stage 8 marks the item as 'mastered'.
 */
export const STANDARD_INTERVALS: readonly number[] = [
  5 * MINUTE,
  30 * MINUTE,
  12 * HOUR,
  1 * DAY,
  2 * DAY,
  4 * DAY,
  7 * DAY,
  15 * DAY,
];

export const CRAM_INTERVALS: readonly number[] = [
  5 * MINUTE,
  20 * MINUTE,
  2 * HOUR,
  6 * HOUR,
  12 * HOUR,
  1 * DAY,
  2 * DAY,
  4 * DAY,
];

export const MAX_STAGE = 8;

export function getLocalDateKey(now: number = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getStartOfLocalDay(now: number = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function getEndOfLocalDay(now: number = Date.now()): number {
  return getStartOfLocalDay(now) + DAY - 1;
}

export function getIntervalMs(stage: number, mode: CurveMode): number {
  const table = mode === 'cram' ? CRAM_INTERVALS : STANDARD_INTERVALS;
  const clamped = Math.max(1, Math.min(MAX_STAGE, Math.round(stage)));
  return table[clamped - 1];
}

export function formatIntervalLabel(ms: number): string {
  if (ms < HOUR) {
    const mins = Math.max(1, Math.round(ms / MINUTE));
    return `${mins}分钟后`;
  }
  if (ms < DAY) {
    const hours = Math.round(ms / HOUR);
    return `${hours}小时后`;
  }
  const days = Math.round(ms / DAY);
  return `${days}天后`;
}

export function getMemoryRecord(
  memoryMap: Record<number, MemoryRecord>,
  questionId: number,
): MemoryRecord {
  return (
    memoryMap[questionId] ?? {
      questionId,
      status: 'new',
      stage: 0,
      nextReviewAt: 0,
      reviewCount: 0,
      lapseCount: 0,
      lastReviewedAt: 0,
    }
  );
}

export function applyCorrectAnswer(
  record: MemoryRecord,
  mode: CurveMode,
  now: number = Date.now(),
): MemoryRecord {
  const nextStage = Math.min(MAX_STAGE, record.stage + 1);
  const interval = getIntervalMs(nextStage, mode);
  return {
    questionId: record.questionId,
    status: nextStage >= MAX_STAGE ? 'mastered' : 'learning',
    stage: nextStage,
    nextReviewAt: now + interval,
    reviewCount: record.reviewCount + 1,
    lapseCount: record.lapseCount,
    lastReviewedAt: now,
  };
}

/**
 * Called when the user tapped "有点模糊" right after answering correctly.
 * Keeps stage unpromoted (at least 1) and schedules a shorter reinforcement interval.
 */
export function applyFuzzyAdjustment(
  previousRecord: MemoryRecord,
  currentRecord: MemoryRecord,
  mode: CurveMode,
  now: number = Date.now(),
): MemoryRecord {
  const keptStage = Math.max(1, Math.min(MAX_STAGE - 1, previousRecord.stage));
  const baseInterval = getIntervalMs(keptStage, mode);
  const shortenedInterval = Math.max(5 * MINUTE, Math.round(baseInterval * 0.4));
  return {
    questionId: currentRecord.questionId,
    status: 'learning',
    stage: keptStage,
    nextReviewAt: now + shortenedInterval,
    reviewCount: currentRecord.reviewCount,
    lapseCount: currentRecord.lapseCount,
    lastReviewedAt: now,
  };
}

export function applyWrongAnswer(
  record: MemoryRecord,
  mode: CurveMode,
  now: number = Date.now(),
): MemoryRecord {
  const interval = getIntervalMs(1, mode);
  return {
    questionId: record.questionId,
    status: 'learning',
    stage: 1,
    nextReviewAt: now + interval,
    reviewCount: record.reviewCount + 1,
    lapseCount: record.lapseCount + 1,
    lastReviewedAt: now,
  };
}

export function rescheduleOnCurveChange(
  memoryMap: Record<number, MemoryRecord>,
  newMode: CurveMode,
): Record<number, MemoryRecord> {
  const next: Record<number, MemoryRecord> = {};
  for (const [idStr, rec] of Object.entries(memoryMap)) {
    const id = Number(idStr);
    if (rec.status !== 'new' && rec.lastReviewedAt > 0 && rec.stage >= 1) {
      next[id] = {
        ...rec,
        nextReviewAt: rec.lastReviewedAt + getIntervalMs(rec.stage, newMode),
      };
    } else {
      next[id] = { ...rec };
    }
  }
  return next;
}

export interface ForecastDay {
  label: string;
  dateKey: string;
  count: number;
  isToday: boolean;
}

export interface PlanSummary {
  totalQuestions: number;
  dueCount: number;
  todayNewRemaining: number;
  todayNewDone: number;
  masteredCount: number;
  learningCount: number;
  newCount: number;
  masteryPercent: number;
  forecast7Days: ForecastDay[];
}

export function getEffectiveTodayNewIds(
  dailyNew: DailyNewTracker,
  now: number = Date.now(),
): number[] {
  return dailyNew.date === getLocalDateKey(now) ? dailyNew.questionIds : [];
}

export function getPlanSummary(
  questions: Question[],
  memoryMap: Record<number, MemoryRecord>,
  dailyNew: DailyNewTracker,
  settings: UserSettings,
  now: number = Date.now(),
): PlanSummary {
  let dueCount = 0;
  let masteredCount = 0;
  let learningCount = 0;
  let newCount = 0;

  const todayStart = getStartOfLocalDay(now);
  const forecastBuckets = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(todayStart + i * DAY);
    const label =
      i === 0 ? '今天' : i === 1 ? '明天' : i === 2 ? '后天' : `${d.getMonth() + 1}/${d.getDate()}`;
    return {
      label,
      dateKey: getLocalDateKey(d.getTime()),
      count: 0,
      isToday: i === 0,
    };
  });
  const endOfToday = todayStart + DAY - 1;

  for (const q of questions) {
    const rec = memoryMap[q.id];
    if (!rec || rec.status === 'new') {
      newCount += 1;
      continue;
    }

    if (rec.status === 'mastered') {
      masteredCount += 1;
    } else {
      learningCount += 1;
    }

    if (rec.nextReviewAt <= now) {
      dueCount += 1;
    }

    if (rec.nextReviewAt <= endOfToday) {
      forecastBuckets[0].count += 1;
    } else {
      const dayIndex = Math.floor((rec.nextReviewAt - todayStart) / DAY);
      if (dayIndex >= 1 && dayIndex < 7) {
        forecastBuckets[dayIndex].count += 1;
      }
    }
  }

  const todayIds = getEffectiveTodayNewIds(dailyNew, now);
  const todayNewDone = todayIds.length;
  const todayNewRemaining = Math.min(
    newCount,
    Math.max(0, settings.dailyNewLimit - todayNewDone),
  );

  const masteryPercent =
    questions.length > 0
      ? Math.round((masteredCount / questions.length) * 100)
      : 0;

  return {
    totalQuestions: questions.length,
    dueCount,
    todayNewRemaining,
    todayNewDone,
    masteredCount,
    learningCount,
    newCount,
    masteryPercent,
    forecast7Days: forecastBuckets,
  };
}

export interface StudyGroup {
  questionIds: number[];
  dueIds: number[];
  newIds: number[];
}

export function buildStudyGroup(
  questions: Question[],
  memoryMap: Record<number, MemoryRecord>,
  dailyNew: DailyNewTracker,
  settings: UserSettings,
  now: number = Date.now(),
  allowExtraNew: boolean = false,
): StudyGroup {
  const groupLimit = Math.max(1, settings.groupSize);

  const dueRecords: MemoryRecord[] = [];
  const unseenIds: number[] = [];

  for (const q of questions) {
    const rec = memoryMap[q.id];
    if (!rec || rec.status === 'new') {
      unseenIds.push(q.id);
    } else if (rec.nextReviewAt <= now) {
      dueRecords.push(rec);
    }
  }

  dueRecords.sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  const dueIds = dueRecords.slice(0, groupLimit).map((r) => r.questionId);

  const remainingSlots = groupLimit - dueIds.length;
  const todayNewDone = getEffectiveTodayNewIds(dailyNew, now).length;
  const newQuota = allowExtraNew
    ? remainingSlots
    : Math.max(0, settings.dailyNewLimit - todayNewDone);

  const newIds =
    remainingSlots > 0 ? unseenIds.slice(0, Math.min(remainingSlots, newQuota)) : [];

  return {
    questionIds: [...dueIds, ...newIds],
    dueIds,
    newIds,
  };
}

export function buildAheadReviewGroup(
  questions: Question[],
  memoryMap: Record<number, MemoryRecord>,
  groupSize: number,
): number[] {
  const learned = questions
    .map((q) => memoryMap[q.id])
    .filter((r): r is MemoryRecord => Boolean(r && r.status !== 'new'))
    .sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  return learned.slice(0, Math.max(1, groupSize)).map((r) => r.questionId);
}
