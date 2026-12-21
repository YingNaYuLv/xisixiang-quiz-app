import rawQuestions from '../data/questions.json';
import type { Question, QuestionType } from '../types/quiz';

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

export function shuffleIds(ids: number[]): number[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
