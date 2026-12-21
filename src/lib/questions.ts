import rawQuestions from '../data/questions.json';
import type { Question, QuestionOrderMode, QuestionType } from '../types/quiz';

export const ALL_QUESTIONS: Question[] = rawQuestions as Question[];

export const QUESTION_MAP: Map<number, Question> = new Map(
  ALL_QUESTIONS.map((q) => [q.id, q]),
);

export const CHAPTERS: string[] = Array.from(
  new Set(ALL_QUESTIONS.map((q) => q.chapter)),
);

export const TOTAL_COUNT = ALL_QUESTIONS.length;
export const SINGLE_COUNT = ALL_QUESTIONS.filter((q) => q.type === 'single').length;
export const MULTIPLE_COUNT = ALL_QUESTIONS.filter((q) => q.type === 'multiple').length;

export function filterQuestions(
  typeFilter: 'all' | QuestionType,
  chapterFilter: string,
): Question[] {
  return ALL_QUESTIONS.filter((q) => {
    if (typeFilter !== 'all' && q.type !== typeFilter) return false;
    if (chapterFilter !== 'all' && q.chapter !== chapterFilter) return false;
    return true;
  });
}

export function shuffleIds(
  ids: number[],
  rng: () => number = Math.random,
): number[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getTypePools(chapterFilter: string = 'all'): {
  singleIds: number[];
  multipleIds: number[];
} {
  const singleIds: number[] = [];
  const multipleIds: number[] = [];
  for (const q of ALL_QUESTIONS) {
    if (chapterFilter !== 'all' && q.chapter !== chapterFilter) continue;
    if (q.type === 'single') singleIds.push(q.id);
    else multipleIds.push(q.id);
  }
  return { singleIds, multipleIds };
}

export interface CustomDrawResult {
  questionIds: number[];
  singleIds: number[];
  multipleIds: number[];
  availableSingle: number;
  availableMultiple: number;
}

export function drawCustomQuestions(config: {
  singleCount: number;
  multipleCount: number;
  orderMode: QuestionOrderMode;
  chapterFilter?: string;
  rng?: () => number;
}): CustomDrawResult {
  const {
    singleCount,
    multipleCount,
    orderMode,
    chapterFilter = 'all',
    rng = Math.random,
  } = config;

  const { singleIds: singlePool, multipleIds: multiplePool } =
    getTypePools(chapterFilter);

  const takeSingle = Math.max(0, Math.min(singlePool.length, Math.round(singleCount)));
  const takeMultiple = Math.max(
    0,
    Math.min(multiplePool.length, Math.round(multipleCount)),
  );

  const sampledSingle =
    takeSingle > 0 ? shuffleIds(singlePool, rng).slice(0, takeSingle) : [];
  const sampledMultiple =
    takeMultiple > 0 ? shuffleIds(multiplePool, rng).slice(0, takeMultiple) : [];

  const questionIds =
    orderMode === 'mixed'
      ? shuffleIds([...sampledSingle, ...sampledMultiple], rng)
      : [...sampledSingle, ...sampledMultiple];

  return {
    questionIds,
    singleIds: sampledSingle,
    multipleIds: sampledMultiple,
    availableSingle: singlePool.length,
    availableMultiple: multiplePool.length,
  };
}
