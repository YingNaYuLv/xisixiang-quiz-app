import type {
  DailyNewTracker,
  MemoryRecord,
  Question,
  UserSettings,
} from '../types/quiz';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DEFAULT_EXAM_DATE = '2026-12-29';
export const DATE_STRING_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 6-stage exam-sprint Ebbinghaus intervals in milliseconds.
 * Stage 1..6: 5m -> 30m -> 4h -> 12h -> 1d -> 2d (stage 6 marks 'mastered').
 */
export const SPRINT_INTERVALS: readonly number[] = [
  5 * MINUTE,
  30 * MINUTE,
  4 * HOUR,
  12 * HOUR,
  1 * DAY,
  2 * DAY,
];

export const MAX_STAGE = 6;

export function getLocalDateKey(now: number = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_STRING_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d
  );
}

export function parseLocalDate(dateStr: string): Date {
  const safe = isValidDateKey(dateStr) ? dateStr : DEFAULT_EXAM_DATE;
  const [y, m, d] = safe.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function formatMonthDay(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return `${dt.getMonth() + 1}月${dt.getDate()}日`;
}

export function formatSlashDate(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return `${dt.getMonth() + 1}/${dt.getDate()}`;
}

export function formatShortDateTime(ms: number): string {
  const d = new Date(ms);
  const mm = d.getMonth() + 1;
  const dd = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${min}`;
}

export function getStartOfLocalDay(now: number = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function getDaysUntilExam(
  examDate: string,
  now: number = Date.now(),
): number {
  const todayStart = getStartOfLocalDay(now);
  const examStart = parseLocalDate(examDate).getTime();
  return Math.round((examStart - todayStart) / DAY);
}

/**
 * Latest review cutoff: 22:00 on the day before the exam (local time).
 * For default '2026-12-29', returns 2026-12-28 22:00:00.000 local time.
 */
export function getExamCutoffMs(examDate: string): number {
  const examStart = parseLocalDate(examDate);
  return new Date(
    examStart.getFullYear(),
    examStart.getMonth(),
    examStart.getDate() - 1,
    22,
    0,
    0,
    0,
  ).getTime();
}

export function clampReviewToExamCutoff(
  rawNextAt: number,
  examDate: string,
  now: number,
): { nextReviewAt: number; wasClamped: boolean } {
  const cutoff = getExamCutoffMs(examDate);
  const examEndOfDay = parseLocalDate(examDate).getTime() + DAY - 1;

  if (now < cutoff) {
    if (rawNextAt > cutoff) {
      return { nextReviewAt: cutoff, wasClamped: true };
    }
    return { nextReviewAt: rawNextAt, wasClamped: false };
  }

  if (now < examEndOfDay) {
    const capped = Math.min(rawNextAt, now + 2 * HOUR, examEndOfDay);
    return { nextReviewAt: capped, wasClamped: capped < rawNextAt };
  }

  return { nextReviewAt: rawNextAt, wasClamped: false };
}

export function getIntervalMs(stage: number): number {
  const clamped = Math.max(1, Math.min(MAX_STAGE, Math.round(stage)));
  return SPRINT_INTERVALS[clamped - 1];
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
  examDate: string = DEFAULT_EXAM_DATE,
  now: number = Date.now(),
): MemoryRecord {
  const nextStage = Math.min(MAX_STAGE, record.stage + 1);
  const interval = getIntervalMs(nextStage);
  const { nextReviewAt } = clampReviewToExamCutoff(now + interval, examDate, now);
  return {
    questionId: record.questionId,
    status: nextStage >= MAX_STAGE ? 'mastered' : 'learning',
    stage: nextStage,
    nextReviewAt,
    reviewCount: record.reviewCount + 1,
    lapseCount: record.lapseCount,
    lastReviewedAt: now,
  };
}

/**
 * Called when the user tapped "有点模糊" right after answering correctly.
 * Keeps stage unpromoted (at least 1, below MAX_STAGE) and schedules a shorter reinforcement interval.
 */
export function applyFuzzyAdjustment(
  previousRecord: MemoryRecord,
  currentRecord: MemoryRecord,
  examDate: string = DEFAULT_EXAM_DATE,
  now: number = Date.now(),
): MemoryRecord {
  const keptStage = Math.max(1, Math.min(MAX_STAGE - 1, previousRecord.stage));
  const baseInterval = getIntervalMs(keptStage);
  const shortenedInterval = Math.max(5 * MINUTE, Math.round(baseInterval * 0.4));
  const { nextReviewAt } = clampReviewToExamCutoff(
    now + shortenedInterval,
    examDate,
    now,
  );
  return {
    questionId: currentRecord.questionId,
    status: 'learning',
    stage: keptStage,
    nextReviewAt,
    reviewCount: currentRecord.reviewCount,
    lapseCount: currentRecord.lapseCount,
    lastReviewedAt: now,
  };
}

export function applyWrongAnswer(
  record: MemoryRecord,
  examDate: string = DEFAULT_EXAM_DATE,
  now: number = Date.now(),
): MemoryRecord {
  const interval = getIntervalMs(1);
  const { nextReviewAt } = clampReviewToExamCutoff(now + interval, examDate, now);
  return {
    questionId: record.questionId,
    status: 'learning',
    stage: 1,
    nextReviewAt,
    reviewCount: record.reviewCount + 1,
    lapseCount: record.lapseCount + 1,
    lastReviewedAt: now,
  };
}

/**
 * Smoothly maps legacy memory records (e.g. stages 7-8) to the 6-stage sprint curve
 * and clamps any nextReviewAt past the exam cutoff window.
 */
export function reclampMemoryMapForExamDate(
  memoryMap: Record<number, MemoryRecord>,
  examDate: string,
  now: number = Date.now(),
): Record<number, MemoryRecord> {
  const next: Record<number, MemoryRecord> = {};
  for (const [idStr, rec] of Object.entries(memoryMap)) {
    const id = Number(idStr);
    const clampedStage = Math.max(0, Math.min(MAX_STAGE, Math.round(rec.stage)));
    const nextStatus: MemoryRecord['status'] =
      rec.status === 'new'
        ? 'new'
        : clampedStage >= MAX_STAGE || rec.status === 'mastered'
          ? 'mastered'
          : 'learning';
    const nextReviewAt =
      nextStatus !== 'new' && rec.nextReviewAt > 0
        ? clampReviewToExamCutoff(rec.nextReviewAt, examDate, now).nextReviewAt
        : rec.nextReviewAt;

    next[id] = {
      ...rec,
      status: nextStatus,
      stage: nextStatus === 'mastered' ? MAX_STAGE : clampedStage,
      nextReviewAt,
    };
  }
  return next;
}

export interface DailyRecommendation {
  recommended: number;
  daysRemaining: number;
  learningDays: number;
  isBufferPhase: boolean;
}

export function calculateRecommendedDailyNewLimit(
  unseenCount: number,
  todayNewDone: number,
  examDate: string,
  now: number = Date.now(),
): DailyRecommendation {
  const daysRemaining = getDaysUntilExam(examDate, now);
  const isBufferPhase = daysRemaining <= 2;
  const learningDays = isBufferPhase
    ? Math.max(1, daysRemaining)
    : Math.max(1, daysRemaining - 2);
  const unseenBase = Math.max(0, unseenCount) + Math.max(0, todayNewDone);

  if (unseenBase === 0) {
    return { recommended: 0, daysRemaining, learningDays, isBufferPhase };
  }

  return {
    recommended: Math.ceil(unseenBase / learningDays),
    daysRemaining,
    learningDays,
    isBufferPhase,
  };
}

export function getEffectiveTodayNewIds(
  dailyNew: DailyNewTracker,
  now: number = Date.now(),
): number[] {
  return dailyNew.date === getLocalDateKey(now) ? dailyNew.questionIds : [];
}

export function getEffectiveDailyNewLimit(
  questions: Question[],
  memoryMap: Record<number, MemoryRecord>,
  dailyNew: DailyNewTracker,
  settings: UserSettings,
  now: number = Date.now(),
): number {
  if (!settings.autoDailyNewLimit) {
    return Math.max(1, settings.dailyNewLimit);
  }
  let unseenCount = 0;
  for (const q of questions) {
    const rec = memoryMap[q.id];
    if (!rec || rec.status === 'new') unseenCount += 1;
  }
  const todayDone = getEffectiveTodayNewIds(dailyNew, now).length;
  return calculateRecommendedDailyNewLimit(
    unseenCount,
    todayDone,
    settings.examDate,
    now,
  ).recommended;
}

export interface ForecastDay {
  label: string;
  dateKey: string;
  count: number;
  isToday: boolean;
  isExamDay: boolean;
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
  daysRemaining: number;
  examCutoffMs: number;
  recommendedDailyNewLimit: number;
  effectiveDailyNewLimit: number;
  learningDays: number;
  isBufferPhase: boolean;
  forecastDays: ForecastDay[];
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

  const daysRemaining = getDaysUntilExam(settings.examDate, now);
  const examCutoffMs = getExamCutoffMs(settings.examDate);
  const todayStart = getStartOfLocalDay(now);

  const numDays =
    daysRemaining >= 0 && daysRemaining <= 13
      ? daysRemaining + 1
      : daysRemaining > 13
        ? 14
        : 7;

  const forecastBuckets: ForecastDay[] = Array.from({ length: numDays }, (_, i) => {
    const d = new Date(todayStart + i * DAY);
    const isToday = i === 0;
    const isExamDay = i === daysRemaining;
    const label = isToday
      ? isExamDay
        ? '今日考'
        : '今天'
      : `${d.getMonth() + 1}/${d.getDate()}`;
    return {
      label,
      dateKey: getLocalDateKey(d.getTime()),
      count: 0,
      isToday,
      isExamDay,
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
      if (dayIndex >= 1 && dayIndex < numDays) {
        forecastBuckets[dayIndex].count += 1;
      }
    }
  }

  const todayIds = getEffectiveTodayNewIds(dailyNew, now);
  const todayNewDone = todayIds.length;
  const recInfo = calculateRecommendedDailyNewLimit(
    newCount,
    todayNewDone,
    settings.examDate,
    now,
  );
  const effectiveDailyNewLimit = settings.autoDailyNewLimit
    ? recInfo.recommended
    : Math.max(1, settings.dailyNewLimit);

  const todayNewRemaining = Math.min(
    newCount,
    Math.max(0, effectiveDailyNewLimit - todayNewDone),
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
    daysRemaining,
    examCutoffMs,
    recommendedDailyNewLimit: recInfo.recommended,
    effectiveDailyNewLimit,
    learningDays: recInfo.learningDays,
    isBufferPhase: recInfo.isBufferPhase,
    forecastDays: forecastBuckets,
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
  const effectiveLimit = getEffectiveDailyNewLimit(
    questions,
    memoryMap,
    dailyNew,
    settings,
    now,
  );
  const newQuota = allowExtraNew
    ? remainingSlots
    : Math.max(0, effectiveLimit - todayNewDone);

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
