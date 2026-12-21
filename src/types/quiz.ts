export type QuestionType = 'single' | 'multiple';

export interface QuestionOption {
  key: string;
  text: string;
}

export interface Question {
  id: number;
  chapter: string;
  type: QuestionType;
  stem: string;
  options: QuestionOption[];
  answer: string[];
  explanation: string;
}

export type CurveMode = 'standard' | 'cram';
export type ThemeMode = 'light' | 'dark' | 'system';
export type WrongRemovalPolicy = 'after1' | 'after2' | 'manual';

export interface MemoryRecord {
  questionId: number;
  status: 'new' | 'learning' | 'mastered';
  stage: number; // 0..8
  nextReviewAt: number;
  reviewCount: number;
  lapseCount: number;
  lastReviewedAt: number;
}

export interface WrongRecord {
  questionId: number;
  wrongCount: number;
  lastWrongAt: number;
  consecutiveCorrect: number;
}

export interface UserSettings {
  theme: ThemeMode;
  curveMode: CurveMode;
  dailyNewLimit: number;
  groupSize: number;
  autoNextSingle: boolean;
  wrongRemovalPolicy: WrongRemovalPolicy;
}

export interface PracticeStats {
  totalAttempts: number;
  totalCorrect: number;
  sequentialCursor: number;
  lastStudiedAt: number;
}

export interface DailyNewTracker {
  date: string; // YYYY-MM-DD local
  questionIds: number[];
}

export interface AppState {
  version: 1;
  memoryMap: Record<number, MemoryRecord>;
  wrongBook: Record<number, WrongRecord>;
  favorites: number[];
  stats: PracticeStats;
  dailyNew: DailyNewTracker;
  settings: UserSettings;
}

export type QuizMode =
  | 'ebbinghaus'
  | 'sequential'
  | 'random'
  | 'mock'
  | 'wrong'
  | 'favorites';

export interface ActiveSessionConfig {
  mode: QuizMode;
  title: string;
  questionIds: number[];
  startIndex?: number;
  initialDueIds?: number[];
  initialNewIds?: number[];
  updateSequentialCursor?: boolean;
  cursorPoolIds?: number[];
  mockTimeStart?: number;
}

export type MainTab = 'plan' | 'practice' | 'collection' | 'profile';
