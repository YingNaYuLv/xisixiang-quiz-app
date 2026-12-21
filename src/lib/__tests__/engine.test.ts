import { describe, expect, it } from 'vitest';
import {
  ALL_QUESTIONS,
  CHAPTERS,
  MULTIPLE_COUNT,
  SINGLE_COUNT,
} from '../questions';
import {
  CRAM_INTERVALS,
  STANDARD_INTERVALS,
  applyCorrectAnswer,
  applyFuzzyAdjustment,
  applyWrongAnswer,
  buildStudyGroup,
  getLocalDateKey,
  getMemoryRecord,
  getPlanSummary,
  rescheduleOnCurveChange,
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

const NOW = new Date('2026-12-21T10:00:00+08:00').getTime();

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

describe('ebbinghaus engine', () => {
  it('progresses stages 1..8 under standard and cram modes and marks mastered at stage 8', () => {
    let rec = getMemoryRecord({}, 1);
    for (let s = 1; s <= 8; s += 1) {
      rec = applyCorrectAnswer(rec, 'standard', NOW);
      expect(rec.stage).toBe(s);
      expect(rec.nextReviewAt - NOW).toBe(STANDARD_INTERVALS[s - 1]);
      expect(rec.status).toBe(s === 8 ? 'mastered' : 'learning');
    }

    let cramRec = getMemoryRecord({}, 2);
    cramRec = applyCorrectAnswer(cramRec, 'cram', NOW);
    expect(cramRec.stage).toBe(1);
    expect(cramRec.nextReviewAt - NOW).toBe(CRAM_INTERVALS[0]);
    cramRec = applyCorrectAnswer(cramRec, 'cram', NOW);
    expect(cramRec.stage).toBe(2);
    expect(cramRec.nextReviewAt - NOW).toBe(CRAM_INTERVALS[1]);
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
    const afterCorrect = applyCorrectAnswer(prev, 'standard', NOW);
    expect(afterCorrect.stage).toBe(4);

    const fuzzy = applyFuzzyAdjustment(prev, afterCorrect, 'standard', NOW);
    expect(fuzzy.stage).toBe(3); // not promoted
    expect(fuzzy.status).toBe('learning');
    expect(fuzzy.nextReviewAt - NOW).toBeLessThan(STANDARD_INTERVALS[2]);
  });

  it('resets stage to 1 and increments lapseCount on wrong answer', () => {
    const prev = {
      questionId: 9,
      status: 'mastered' as const,
      stage: 8,
      nextReviewAt: NOW - 1000,
      reviewCount: 8,
      lapseCount: 0,
      lastReviewedAt: NOW - 100000,
    };
    const wrong = applyWrongAnswer(prev, 'standard', NOW);
    expect(wrong.stage).toBe(1);
    expect(wrong.status).toBe('learning');
    expect(wrong.lapseCount).toBe(1);
    expect(wrong.nextReviewAt - NOW).toBe(STANDARD_INTERVALS[0]);
  });

  it('reschedules review timestamps when switching curve mode', () => {
    const rec = applyCorrectAnswer(getMemoryRecord({}, 1), 'standard', NOW);
    const stage3 = applyCorrectAnswer(applyCorrectAnswer(rec, 'standard', NOW), 'standard', NOW);
    const map = { 1: stage3 };
    const cramMap = rescheduleOnCurveChange(map, 'cram');
    expect(cramMap[1].nextReviewAt - NOW).toBe(CRAM_INTERVALS[2]);
  });

  it('prioritizes due items before new items up to groupSize and dailyNewLimit', () => {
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
      groupSize: 5,
      dailyNewLimit: 4,
    };

    const group = buildStudyGroup(ALL_QUESTIONS, memoryMap, dailyNew, settings, NOW);
    expect(group.dueIds).toEqual([20, 10]); // earliest due first
    expect(group.newIds).toHaveLength(3);
    expect(group.questionIds).toHaveLength(5);

    const summary = getPlanSummary(ALL_QUESTIONS, memoryMap, dailyNew, settings, NOW);
    expect(summary.dueCount).toBe(2);
    expect(summary.todayNewRemaining).toBe(4);
    expect(summary.forecast7Days).toHaveLength(7);
    expect(summary.forecast7Days[0].count).toBe(2);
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

    // after1 policy
    let s1 = createInitialState(NOW);
    s1 = { ...s1, settings: { ...s1.settings, wrongRemovalPolicy: 'after1' } };
    s1 = recordAnswerInStore(s1, { questionId: 2, isCorrect: false, mode: 'random', now: NOW }).nextState;
    s1 = recordAnswerInStore(s1, { questionId: 2, isCorrect: true, mode: 'wrong', now: NOW + 1000 }).nextState;
    expect(s1.wrongBook[2]).toBeUndefined();

    // manual policy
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

    expect(() => parseAndValidateBackupJson('not json', NOW)).toThrow();
    expect(() => parseAndValidateBackupJson('{"version":99}', NOW)).toThrow();
  });
});
