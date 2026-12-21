import { describe, expect, it } from 'vitest';
import {
  ALL_QUESTIONS,
  CHAPTERS,
  MULTIPLE_COUNT,
  QUESTION_MAP,
  SINGLE_COUNT,
  drawCustomQuestions,
} from '../questions';
import {
  DEFAULT_EXAM_DATE,
  MAX_STAGE,
  SPRINT_INTERVALS,
  applyCorrectAnswer,
  applyFuzzyAdjustment,
  applyWrongAnswer,
  buildStudyGroup,
  calculateRecommendedDailyNewLimit,
  clampReviewToExamCutoff,
  getDaysUntilExam,
  getExamCutoffMs,
  getLocalDateKey,
  getMemoryRecord,
  getPlanSummary,
  reclampMemoryMapForExamDate,
} from '../ebbinghaus';
import {
  clearAllRecords,
  clearFavorites,
  clearPracticeProgressAndStats,
  clearWrongBook,
  createInitialState,
  exportBackupJson,
  markFuzzyInStore,
  parseAndValidateBackupJson,
  recordAnswerInStore,
  resetEbbinghausProgress,
  toggleFavoriteInStore,
} from '../storage';

const NOW = new Date(2026, 11, 21, 10, 0, 0).getTime(); // 2026-12-21 10:00 local

describe('question bank integrity', () => {
  it('loads all 346 questions with exact single/multiple counts and no manual-check notes', () => {
    expect(ALL_QUESTIONS).toHaveLength(346);
    expect(SINGLE_COUNT).toBe(201);
    expect(MULTIPLE_COUNT).toBe(145);
    expect(CHAPTERS).toHaveLength(18);

    const serialized = JSON.stringify(ALL_QUESTIONS);
    expect(serialized).not.toContain('核对');
    expect(serialized).not.toContain('人工');
    expect(serialized).not.toContain('⚠');
  });
});

describe('6-stage exam-sprint ebbinghaus engine', () => {
  it('progresses stages 1..6 and marks mastered at stage 6', () => {
    expect(MAX_STAGE).toBe(6);
    let rec = getMemoryRecord({}, 1);
    for (let s = 1; s <= 6; s += 1) {
      rec = applyCorrectAnswer(rec, DEFAULT_EXAM_DATE, NOW);
      expect(rec.stage).toBe(s);
      expect(rec.nextReviewAt - NOW).toBe(SPRINT_INTERVALS[s - 1]);
      expect(rec.status).toBe(s === 6 ? 'mastered' : 'learning');
    }
  });

  it('clamps review timestamps to 22:00 on the day before exam', () => {
    const dec28Morning = new Date(2026, 11, 28, 9, 0, 0).getTime();
    const cutoff = getExamCutoffMs('2026-12-29');
    expect(new Date(cutoff).getDate()).toBe(28);
    expect(new Date(cutoff).getHours()).toBe(22);

    const rec = {
      questionId: 1,
      status: 'learning' as const,
      stage: 5,
      nextReviewAt: dec28Morning - 1000,
      reviewCount: 5,
      lapseCount: 0,
      lastReviewedAt: dec28Morning - 10_000,
    };
    const next = applyCorrectAnswer(rec, '2026-12-29', dec28Morning);
    expect(next.stage).toBe(6);
    expect(next.status).toBe('mastered');
    expect(next.nextReviewAt).toBe(cutoff);

    // After cutoff on exam eve, caps near-term review before end of exam day
    const lateDec28 = new Date(2026, 11, 28, 22, 30, 0).getTime();
    const clampedLate = clampReviewToExamCutoff(
      lateDec28 + 2 * 24 * 3600 * 1000,
      '2026-12-29',
      lateDec28,
    );
    expect(clampedLate.wasClamped).toBe(true);
    expect(clampedLate.nextReviewAt).toBe(lateDec28 + 2 * 3600 * 1000);
  });

  it('handles fuzzy adjustment without promoting stage and shortens interval', () => {
    const prev = {
      questionId: 5,
      status: 'learning' as const,
      stage: 3,
      nextReviewAt: NOW - 1000,
      reviewCount: 3,
      lapseCount: 0,
      lastReviewedAt: NOW - 50_000,
    };
    const afterCorrect = applyCorrectAnswer(prev, DEFAULT_EXAM_DATE, NOW);
    expect(afterCorrect.stage).toBe(4);

    const fuzzy = applyFuzzyAdjustment(prev, afterCorrect, DEFAULT_EXAM_DATE, NOW);
    expect(fuzzy.stage).toBe(3); // not promoted
    expect(fuzzy.status).toBe('learning');
    expect(fuzzy.nextReviewAt - NOW).toBeLessThan(SPRINT_INTERVALS[2]);
  });

  it('resets stage to 1 and increments lapseCount on wrong answer', () => {
    const prev = {
      questionId: 9,
      status: 'mastered' as const,
      stage: 6,
      nextReviewAt: NOW - 1000,
      reviewCount: 6,
      lapseCount: 0,
      lastReviewedAt: NOW - 100000,
    };
    const wrong = applyWrongAnswer(prev, DEFAULT_EXAM_DATE, NOW);
    expect(wrong.stage).toBe(1);
    expect(wrong.status).toBe('learning');
    expect(wrong.lapseCount).toBe(1);
    expect(wrong.nextReviewAt - NOW).toBe(SPRINT_INTERVALS[0]);
  });

  it('calculates countdown, 9-day forecast, and recommended daily new limit', () => {
    expect(getDaysUntilExam('2026-12-29', NOW)).toBe(8);

    // 346 unseen, 8 days left, 2-day buffer => ceil(346 / 6) = 58
    const rec = calculateRecommendedDailyNewLimit(346, 0, '2026-12-29', NOW);
    expect(rec.recommended).toBe(58);
    expect(rec.learningDays).toBe(6);
    expect(rec.isBufferPhase).toBe(false);

    // Stable mid-day after learning 10 new questions
    const midDay = calculateRecommendedDailyNewLimit(336, 10, '2026-12-29', NOW);
    expect(midDay.recommended).toBe(58);

    // Last 2 days buffer phase splits across remaining days
    const dec27 = new Date(2026, 11, 27, 10, 0, 0).getTime();
    const lastTwo = calculateRecommendedDailyNewLimit(40, 0, '2026-12-29', dec27);
    expect(lastTwo.isBufferPhase).toBe(true);
    expect(lastTwo.learningDays).toBe(2);
    expect(lastTwo.recommended).toBe(20);

    const state = createInitialState(NOW);
    const summary = getPlanSummary(ALL_QUESTIONS, {}, state.dailyNew, state.settings, NOW);
    expect(summary.daysRemaining).toBe(8);
    expect(summary.recommendedDailyNewLimit).toBe(58);
    expect(summary.effectiveDailyNewLimit).toBe(58);
    expect(summary.forecastDays).toHaveLength(9); // Dec 21..Dec 29 inclusive
    expect(summary.forecastDays[0].isToday).toBe(true);
    expect(summary.forecastDays[8].isExamDay).toBe(true);
    expect(summary.forecastDays[8].label).toBe('12/29');
  });

  it('prioritizes due items before new items up to groupSize and daily limit', () => {
    const memoryMap = {
      10: {
        questionId: 10,
        status: 'learning' as const,
        stage: 1,
        nextReviewAt: NOW - 60_000,
        reviewCount: 1,
        lapseCount: 0,
        lastReviewedAt: NOW - 360_000,
      },
      20: {
        questionId: 20,
        status: 'learning' as const,
        stage: 2,
        nextReviewAt: NOW - 120_000,
        reviewCount: 2,
        lapseCount: 0,
        lastReviewedAt: NOW - 2_000_000,
      },
    };
    const dailyNew = { date: getLocalDateKey(NOW), questionIds: [] };
    const settings = {
      ...createInitialState(NOW).settings,
      autoDailyNewLimit: false,
      groupSize: 5,
      dailyNewLimit: 4,
    };

    const group = buildStudyGroup(ALL_QUESTIONS, memoryMap, dailyNew, settings, NOW);
    expect(group.dueIds).toEqual([20, 10]);
    expect(group.newIds).toHaveLength(3);
    expect(group.questionIds).toHaveLength(5);
  });

  it('smoothly maps legacy stage 7/8 and out-of-window review times on migration', () => {
    const cutoff = getExamCutoffMs('2026-12-29');
    const legacyBackup = JSON.stringify({
      app: 'xisixiang-quiz-app',
      data: {
        version: 1,
        memoryMap: {
          1: {
            questionId: 1,
            status: 'learning',
            stage: 7,
            nextReviewAt: NOW + 15 * 24 * 3600 * 1000, // way after Dec 29
            reviewCount: 7,
            lapseCount: 0,
            lastReviewedAt: NOW - 1000,
          },
          2: {
            questionId: 2,
            status: 'learning',
            stage: 4,
            nextReviewAt: NOW + 10 * 24 * 3600 * 1000,
            reviewCount: 4,
            lapseCount: 0,
            lastReviewedAt: NOW - 1000,
          },
        },
        wrongBook: {},
        favorites: [5],
        stats: { totalAttempts: 10, totalCorrect: 8, sequentialCursor: 4, lastStudiedAt: NOW },
        dailyNew: { date: getLocalDateKey(NOW), questionIds: [] },
        settings: {
          theme: 'dark',
          curveMode: 'standard',
          dailyNewLimit: 20,
          groupSize: 10,
          autoNextSingle: true,
          wrongRemovalPolicy: 'after2',
        },
      },
    });

    const migrated = parseAndValidateBackupJson(legacyBackup, NOW);
    expect(migrated.settings.examDate).toBe('2026-12-29');
    expect(migrated.settings.autoDailyNewLimit).toBe(true);
    expect(migrated.memoryMap[1].stage).toBe(6);
    expect(migrated.memoryMap[1].status).toBe('mastered');
    expect(migrated.memoryMap[1].nextReviewAt).toBe(cutoff);
    expect(migrated.memoryMap[2].stage).toBe(4);
    expect(migrated.memoryMap[2].nextReviewAt).toBe(cutoff);
    expect(migrated.favorites).toEqual([5]);

    const reclamped = reclampMemoryMapForExamDate(migrated.memoryMap, '2026-12-26', NOW);
    expect(reclamped[2].nextReviewAt).toBe(getExamCutoffMs('2026-12-26'));
  });
});

describe('storage reducers, wrong book policies, cleanup, and backup', () => {
  it('supports wrong book auto-removal after 1, 2, or manual policy', () => {
    let state = createInitialState(NOW);
    state = { ...state, settings: { ...state.settings, wrongRemovalPolicy: 'after2' } };
    state = recordAnswerInStore(state, { questionId: 1, isCorrect: false, mode: 'random', now: NOW }).nextState;
    expect(state.wrongBook[1].wrongCount).toBe(1);

    state = recordAnswerInStore(state, { questionId: 1, isCorrect: true, mode: 'wrong', now: NOW + 1000 }).nextState;
    expect(state.wrongBook[1]).toBeDefined();
    expect(state.wrongBook[1].consecutiveCorrect).toBe(1);

    const res2 = recordAnswerInStore(state, { questionId: 1, isCorrect: true, mode: 'wrong', now: NOW + 2000 });
    expect(res2.removedFromWrong).toBe(true);
    expect(res2.nextState.wrongBook[1]).toBeUndefined();

    let s1 = createInitialState(NOW);
    s1 = { ...s1, settings: { ...s1.settings, wrongRemovalPolicy: 'after1' } };
    s1 = recordAnswerInStore(s1, { questionId: 2, isCorrect: false, mode: 'random', now: NOW }).nextState;
    s1 = recordAnswerInStore(s1, { questionId: 2, isCorrect: true, mode: 'wrong', now: NOW + 1000 }).nextState;
    expect(s1.wrongBook[2]).toBeUndefined();

    let sm = createInitialState(NOW);
    sm = { ...sm, settings: { ...sm.settings, wrongRemovalPolicy: 'manual' } };
    sm = recordAnswerInStore(sm, { questionId: 3, isCorrect: false, mode: 'random', now: NOW }).nextState;
    sm = recordAnswerInStore(sm, { questionId: 3, isCorrect: true, mode: 'wrong', now: NOW + 1000 }).nextState;
    expect(sm.wrongBook[3]).toBeDefined();
  });

  it('isolates all 5 cleanup actions properly', () => {
    let state = createInitialState(NOW);
    const ans = recordAnswerInStore(state, {
      questionId: 1,
      isCorrect: true,
      mode: 'ebbinghaus',
      now: NOW,
      nextSequentialCursor: 15,
    });
    state = ans.nextState;
    state = markFuzzyInStore(state, 1, ans.previousMemory!, NOW).nextState;
    state = recordAnswerInStore(state, {
      questionId: 2,
      isCorrect: false,
      mode: 'ebbinghaus',
      now: NOW,
    }).nextState;
    state = toggleFavoriteInStore(state, 5);

    const noStats = clearPracticeProgressAndStats(state);
    expect(noStats.stats.totalAttempts).toBe(0);
    expect(noStats.stats.sequentialCursor).toBe(0);
    expect(Object.keys(noStats.wrongBook)).toHaveLength(1);
    expect(noStats.favorites).toEqual([5]);
    expect(Object.keys(noStats.memoryMap)).toHaveLength(2);

    const noEbb = resetEbbinghausProgress(state, NOW);
    expect(Object.keys(noEbb.memoryMap)).toHaveLength(0);
    expect(noEbb.dailyNew.questionIds).toHaveLength(0);
    expect(Object.keys(noEbb.wrongBook)).toHaveLength(1);
    expect(noEbb.favorites).toEqual([5]);

    const noWrong = clearWrongBook(state);
    expect(Object.keys(noWrong.wrongBook)).toHaveLength(0);
    expect(noWrong.favorites).toEqual([5]);

    const noFav = clearFavorites(state);
    expect(noFav.favorites).toEqual([]);
    expect(Object.keys(noFav.wrongBook)).toHaveLength(1);

    const wiped = clearAllRecords(state, NOW);
    expect(wiped.stats.totalAttempts).toBe(0);
    expect(Object.keys(wiped.memoryMap)).toHaveLength(0);
    expect(Object.keys(wiped.wrongBook)).toHaveLength(0);
    expect(wiped.favorites).toEqual([]);
  });

  it('round-trips JSON backup export/import and rejects invalid JSON', () => {
    let state = createInitialState(NOW);
    state = toggleFavoriteInStore(state, 12);
    state = recordAnswerInStore(state, { questionId: 3, isCorrect: false, mode: 'mock', now: NOW }).nextState;

    const json = exportBackupJson(state);
    const restored = parseAndValidateBackupJson(json, NOW);
    expect(restored.favorites).toEqual([12]);
    expect(restored.wrongBook[3].wrongCount).toBe(1);
    expect(restored.settings.examDate).toBe('2026-12-29');

    expect(() => parseAndValidateBackupJson('not json', NOW)).toThrow();
    expect(() => parseAndValidateBackupJson('{"version":99}', NOW)).toThrow();
  });

  it('persists custom draw settings including zero counts and order mode', () => {
    let state = createInitialState(NOW);
    expect(state.settings.customDrawSingleCount).toBe(20);
    expect(state.settings.customDrawMultipleCount).toBe(10);
    expect(state.settings.customDrawOrder).toBe('single-first');

    state = {
      ...state,
      settings: {
        ...state.settings,
        customDrawSingleCount: 0,
        customDrawMultipleCount: 15,
        customDrawOrder: 'mixed',
      },
    };
    const restored = parseAndValidateBackupJson(exportBackupJson(state), NOW);
    expect(restored.settings.customDrawSingleCount).toBe(0);
    expect(restored.settings.customDrawMultipleCount).toBe(15);
    expect(restored.settings.customDrawOrder).toBe('mixed');
  });
});

describe('custom single/multiple random draw', () => {
  it('draws exact counts with no duplicates and single-first ordering by default', () => {
    const res = drawCustomQuestions({
      singleCount: 20,
      multipleCount: 10,
      orderMode: 'single-first',
    });
    expect(res.questionIds).toHaveLength(30);
    expect(new Set(res.questionIds).size).toBe(30);
    expect(res.singleIds).toHaveLength(20);
    expect(res.multipleIds).toHaveLength(10);

    // First 20 must be single, last 10 must be multiple
    res.questionIds.slice(0, 20).forEach((id) => {
      expect(QUESTION_MAP.get(id)?.type).toBe('single');
    });
    res.questionIds.slice(20).forEach((id) => {
      expect(QUESTION_MAP.get(id)?.type).toBe('multiple');
    });
  });

  it('supports pure single, pure multiple, zero-zero, max-all, and over-max clamping', () => {
    const pureSingle = drawCustomQuestions({
      singleCount: 5,
      multipleCount: 0,
      orderMode: 'single-first',
    });
    expect(pureSingle.questionIds).toHaveLength(5);
    expect(pureSingle.questionIds.every((id) => QUESTION_MAP.get(id)?.type === 'single')).toBe(true);

    const pureMulti = drawCustomQuestions({
      singleCount: 0,
      multipleCount: 5,
      orderMode: 'single-first',
    });
    expect(pureMulti.questionIds).toHaveLength(5);
    expect(pureMulti.questionIds.every((id) => QUESTION_MAP.get(id)?.type === 'multiple')).toBe(true);

    const zeroAll = drawCustomQuestions({
      singleCount: 0,
      multipleCount: 0,
      orderMode: 'mixed',
    });
    expect(zeroAll.questionIds).toHaveLength(0);

    const maxAll = drawCustomQuestions({
      singleCount: 999,
      multipleCount: 999,
      orderMode: 'single-first',
    });
    expect(maxAll.singleIds).toHaveLength(SINGLE_COUNT);
    expect(maxAll.multipleIds).toHaveLength(MULTIPLE_COUNT);
    expect(maxAll.questionIds).toHaveLength(SINGLE_COUNT + MULTIPLE_COUNT);
    expect(new Set(maxAll.questionIds).size).toBe(SINGLE_COUNT + MULTIPLE_COUNT);

    // Chapter-scoped caps (导论: 7 single, 4 multiple)
    const chapterDraw = drawCustomQuestions({
      singleCount: 50,
      multipleCount: 50,
      orderMode: 'mixed',
      chapterFilter: '导论',
    });
    expect(chapterDraw.availableSingle).toBe(7);
    expect(chapterDraw.availableMultiple).toBe(4);
    expect(chapterDraw.questionIds).toHaveLength(11);
  });

  it('shuffles both types together in mixed mode', () => {
    // Deterministic seeded RNG so test is never flaky
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const res = drawCustomQuestions({
      singleCount: 15,
      multipleCount: 15,
      orderMode: 'mixed',
      rng,
    });
    expect(res.questionIds).toHaveLength(30);
    const firstHalfTypes = new Set(
      res.questionIds.slice(0, 15).map((id) => QUESTION_MAP.get(id)?.type),
    );
    expect(firstHalfTypes.has('single')).toBe(true);
    expect(firstHalfTypes.has('multiple')).toBe(true);
  });
});
