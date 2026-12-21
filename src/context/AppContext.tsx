import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  ActiveSessionConfig,
  AppState,
  MainTab,
  MemoryRecord,
  QuizMode,
  UserSettings,
} from '../types/quiz';
import { reclampMemoryMapForExamDate } from '../lib/ebbinghaus';
import {
  clearAllRecords,
  clearFavorites,
  clearPracticeProgressAndStats,
  clearWrongBook,
  loadState,
  markFuzzyInStore,
  parseAndValidateBackupJson,
  recordAnswerInStore,
  removeWrongItemInStore,
  resetEbbinghausProgress,
  saveState,
  toggleFavoriteInStore,
  type AnswerUpdateResult,
} from '../lib/storage';
import { hideSplashScreenSafe, syncStatusBarTheme } from '../lib/nativeBridge';
import { registerAndroidBackHandler } from '../lib/androidBack';

interface ToastMessage {
  id: number;
  text: string;
}

interface AppContextValue {
  state: AppState;
  isDark: boolean;
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
  activeSession: ActiveSessionConfig | null;
  startSession: (config: ActiveSessionConfig) => void;
  closeSession: () => void;
  toast: ToastMessage | null;
  showToast: (text: string) => void;
  registerBackOverlay: (id: string, onClose: () => void) => () => void;

  // Data actions
  recordAnswer: (params: {
    questionId: number;
    isCorrect: boolean;
    mode: QuizMode;
    nextSequentialCursor?: number;
    isRequeued?: boolean;
  }) => AnswerUpdateResult;
  markFuzzy: (questionId: number, previousRecord: MemoryRecord) => MemoryRecord;
  toggleFavorite: (questionId: number) => void;
  removeWrongItem: (questionId: number) => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  clearStatsOnly: () => void;
  resetEbbinghausOnly: () => void;
  clearWrongBookOnly: () => void;
  clearFavoritesOnly: () => void;
  clearAll: () => void;
  importBackup: (jsonStr: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function resolveIsDark(theme: UserSettings['theme']): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => loadState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [activeTab, setActiveTab] = useState<MainTab>('plan');
  const [activeSession, setActiveSession] = useState<ActiveSessionConfig | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    resolveIsDark('system'),
  );

  const toastTimerRef = useRef<number | null>(null);
  const overlaysRef = useRef<Array<{ id: string; onClose: () => void }>>([]);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const activeSessionRef = useRef(activeSession);
  activeSessionRef.current = activeSession;

  const showToast = useCallback((text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToast({ id, text });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 2200);
  }, []);

  const commitState = useCallback((next: AppState) => {
    stateRef.current = next;
    setState(next);
    saveState(next);
  }, []);

  // Listen to OS theme preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  const isDark =
    state.settings.theme === 'dark' ||
    (state.settings.theme === 'system' && systemPrefersDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0E141B' : '#F7F8FA');
    }
    void syncStatusBarTheme(isDark);
  }, [isDark]);

  useEffect(() => {
    void hideSplashScreenSafe();
  }, []);

  const registerBackOverlay = useCallback((id: string, onClose: () => void) => {
    overlaysRef.current = [
      ...overlaysRef.current.filter((o) => o.id !== id),
      { id, onClose },
    ];
    return () => {
      overlaysRef.current = overlaysRef.current.filter((o) => o.id !== id);
    };
  }, []);

  useEffect(() => {
    return registerAndroidBackHandler(
      () => {
        if (overlaysRef.current.length > 0) {
          const top = overlaysRef.current[overlaysRef.current.length - 1];
          top.onClose();
          return true;
        }
        if (activeSessionRef.current) {
          setActiveSession(null);
          return true;
        }
        if (activeTabRef.current !== 'plan') {
          setActiveTab('plan');
          return true;
        }
        return false;
      },
      () => showToast('再按一次退出应用'),
    );
  }, [showToast]);

  const startSession = useCallback((config: ActiveSessionConfig) => {
    setActiveSession(config);
  }, []);

  const closeSession = useCallback(() => {
    setActiveSession(null);
  }, []);

  const recordAnswer = useCallback(
    (params: {
      questionId: number;
      isCorrect: boolean;
      mode: QuizMode;
      nextSequentialCursor?: number;
      isRequeued?: boolean;
    }) => {
      const result = recordAnswerInStore(stateRef.current, params);
      commitState(result.nextState);
      return result;
    },
    [commitState],
  );

  const markFuzzy = useCallback(
    (questionId: number, previousRecord: MemoryRecord) => {
      const { nextState, adjustedRecord } = markFuzzyInStore(
        stateRef.current,
        questionId,
        previousRecord,
      );
      commitState(nextState);
      return adjustedRecord;
    },
    [commitState],
  );

  const toggleFavorite = useCallback(
    (questionId: number) => {
      const prev = stateRef.current;
      const wasFav = prev.favorites.includes(questionId);
      commitState(toggleFavoriteInStore(prev, questionId));
      showToast(wasFav ? '已取消收藏' : '已加入收藏夹');
    },
    [commitState, showToast],
  );

  const removeWrongItem = useCallback(
    (questionId: number) => {
      commitState(removeWrongItemInStore(stateRef.current, questionId));
      showToast('已从错题本移出');
    },
    [commitState, showToast],
  );

  const updateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      const prev = stateRef.current;
      const nextSettings: UserSettings = { ...prev.settings, ...patch };
      const nextMemoryMap =
        patch.examDate && patch.examDate !== prev.settings.examDate
          ? reclampMemoryMapForExamDate(prev.memoryMap, patch.examDate)
          : prev.memoryMap;
      commitState({
        ...prev,
        settings: nextSettings,
        memoryMap: nextMemoryMap,
      });
    },
    [commitState],
  );

  const clearStatsOnly = useCallback(() => {
    commitState(clearPracticeProgressAndStats(stateRef.current));
    showToast('已清除刷题进度与统计记录');
  }, [commitState, showToast]);

  const resetEbbinghausOnly = useCallback(() => {
    commitState(resetEbbinghausProgress(stateRef.current));
    showToast('已重置艾宾浩斯复习计划');
  }, [commitState, showToast]);

  const clearWrongBookOnly = useCallback(() => {
    commitState(clearWrongBook(stateRef.current));
    showToast('已清空错题本');
  }, [commitState, showToast]);

  const clearFavoritesOnly = useCallback(() => {
    commitState(clearFavorites(stateRef.current));
    showToast('已清空收藏夹');
  }, [commitState, showToast]);

  const clearAll = useCallback(() => {
    commitState(clearAllRecords(stateRef.current));
    showToast('已彻底清除所有学习记录');
  }, [commitState, showToast]);

  const importBackup = useCallback(
    (jsonStr: string) => {
      const imported = parseAndValidateBackupJson(jsonStr);
      commitState(imported);
      showToast('学习数据导入成功');
    },
    [commitState, showToast],
  );

  return (
    <AppContext.Provider
      value={{
        state,
        isDark,
        activeTab,
        setActiveTab,
        activeSession,
        startSession,
        closeSession,
        toast,
        showToast,
        registerBackOverlay,
        recordAnswer,
        markFuzzy,
        toggleFavorite,
        removeWrongItem,
        updateSettings,
        clearStatsOnly,
        resetEbbinghausOnly,
        clearWrongBookOnly,
        clearFavoritesOnly,
        clearAll,
        importBackup,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
