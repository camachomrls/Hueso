import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { loadThemeMode, saveThemeMode, type PersistedThemeMode } from '../lib/storage';
import { darkTheme, lightTheme, type ThemeColors, type ThemeResolvedMode } from './tokens';

export type ThemeMode = PersistedThemeMode;

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedMode: ThemeResolvedMode;
  isDark: boolean;
  colors: ThemeColors;
  setMode: (nextMode: ThemeMode) => void;
  toggleQuickTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('dark');

  useEffect(() => {
    let active = true;
    void loadThemeMode().then((saved) => {
      if (active && saved) {
        setModeState(saved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback((nextMode: ThemeMode) => {
    setModeState(nextMode);
    void saveThemeMode(nextMode);
  }, []);

  const resolvedMode: ThemeResolvedMode = useMemo(() => {
    if (mode === 'system') {
      return systemScheme === 'light' ? 'light' : 'dark';
    }
    return mode;
  }, [mode, systemScheme]);

  const toggleQuickTheme = useCallback(() => {
    const next: ThemeMode = resolvedMode === 'dark' ? 'light' : 'dark';
    setMode(next);
  }, [resolvedMode, setMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      resolvedMode,
      isDark: resolvedMode === 'dark',
      colors: resolvedMode === 'dark' ? darkTheme : lightTheme,
      setMode,
      toggleQuickTheme,
    }),
    [mode, resolvedMode, setMode, toggleQuickTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
