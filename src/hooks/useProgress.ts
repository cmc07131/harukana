import { useState, useEffect, useCallback } from 'react';
import type { ScriptMode } from '../data/kanaData';

export interface AppSettings {
  soundEffects: boolean;
  slowSpeech: boolean;
  scriptMode: ScriptMode;
}

export interface ProgressState {
  // 0 = unseen, 1 = introduced, 2 = practiced, 3 = mastered
  mastery: Record<string, number>;
  mistakes: Record<string, number>;
  streakDays: number;
  lastStudyDate: string | null;
  totalSessions: number;
  bestSprintScore: number;
  settings: AppSettings;
}

const STORAGE_KEY = 'harukana_progress_v1';

const DEFAULT_STATE: ProgressState = {
  mastery: {},
  mistakes: {},
  streakDays: 0,
  lastStudyDate: null,
  totalSessions: 0,
  bestSprintScore: 0,
  settings: {
    soundEffects: true,
    slowSpeech: false,
    scriptMode: 'hiragana',
  },
};

function getTodayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getYesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function loadInitialState(): ProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      settings: {
        ...DEFAULT_STATE.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useProgress() {
  const [state, setState] = useState<ProgressState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in private browsing
    }
  }, [state]);

  const touchStreak = (prev: ProgressState): Pick<ProgressState, 'streakDays' | 'lastStudyDate'> => {
    const today = getTodayStr();
    if (prev.lastStudyDate === today) {
      return { streakDays: prev.streakDays || 1, lastStudyDate: today };
    }
    if (prev.lastStudyDate === getYesterdayStr()) {
      return { streakDays: (prev.streakDays || 0) + 1, lastStudyDate: today };
    }
    return { streakDays: 1, lastStudyDate: today };
  };

  const recordCorrect = useCallback((kanaKey: string, boost = 1) => {
    setState((prev) => {
      const current = prev.mastery[kanaKey] || 0;
      const nextLevel = Math.min(3, current + boost);
      const nextMistakes = { ...prev.mistakes };
      if (nextMistakes[kanaKey] && nextMistakes[kanaKey] > 0) {
        nextMistakes[kanaKey] = Math.max(0, nextMistakes[kanaKey] - 1);
        if (nextMistakes[kanaKey] === 0) delete nextMistakes[kanaKey];
      }
      return {
        ...prev,
        ...touchStreak(prev),
        mastery: { ...prev.mastery, [kanaKey]: nextLevel },
        mistakes: nextMistakes,
      };
    });
  }, []);

  const recordMistake = useCallback((kanaKey: string) => {
    setState((prev) => ({
      ...prev,
      ...touchStreak(prev),
      mistakes: {
        ...prev.mistakes,
        [kanaKey]: (prev.mistakes[kanaKey] || 0) + 1,
      },
    }));
  }, []);

  const completeLesson = useCallback((kanaKeys: string[]) => {
    setState((prev) => {
      const nextMastery = { ...prev.mastery };
      for (const key of kanaKeys) {
        nextMastery[key] = Math.max(nextMastery[key] || 0, 3);
      }
      return {
        ...prev,
        ...touchStreak(prev),
        mastery: nextMastery,
        totalSessions: prev.totalSessions + 1,
      };
    });
  }, []);

  const updateBestSprint = useCallback((score: number) => {
    setState((prev) => ({
      ...prev,
      ...touchStreak(prev),
      bestSprintScore: Math.max(prev.bestSprintScore, score),
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const resetProgress = useCallback(() => {
    setState((prev) => ({
      ...DEFAULT_STATE,
      settings: prev.settings,
    }));
  }, []);

  return {
    state,
    recordCorrect,
    recordMistake,
    completeLesson,
    updateBestSprint,
    updateSettings,
    resetProgress,
  };
}
