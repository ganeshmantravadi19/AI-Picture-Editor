/**
 * Theme Context — Dark Mode / Light Mode with system preference detection.
 * Provides a unified colour palette and spacing system to all components.
 */

import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { useColorScheme } from 'react-native';

// ---------------------------------------------------------------------------
// Colour palettes
// ---------------------------------------------------------------------------

export interface ThemeColors {
  /** Primary brand colour */
  primary: string;
  primaryLight: string;
  primaryDark: string;
  /** Backgrounds */
  background: string;
  surface: string;
  surfaceAlt: string;
  /** Text */
  text: string;
  textSecondary: string;
  textInverse: string;
  /** Status */
  success: string;
  error: string;
  warning: string;
  info: string;
  /** Misc */
  border: string;
  divider: string;
  overlay: string;
  shimmer: string[];
}

const lightColors: ThemeColors = {
  primary: '#b8823f',
  primaryLight: '#faf3eb',
  primaryDark: '#8b5e2b',
  background: '#fafafa',
  surface: '#ffffff',
  surfaceAlt: '#f5f5f5',
  text: '#1c1c1e',
  textSecondary: '#6e6e73',
  textInverse: '#ffffff',
  success: '#10b981',
  error: '#e63946',
  warning: '#f59e0b',
  info: '#3b82f6',
  border: '#e5e5ea',
  divider: '#d1d1d6',
  overlay: 'rgba(0,0,0,0.65)',
  shimmer: ['#e5e5ea', '#f5f5f5', '#e5e5ea'],
};

const darkColors: ThemeColors = {
  primary: '#d9a15b',
  primaryLight: '#3a2e1c',
  primaryDark: '#f0c088',
  background: '#121212',
  surface: '#1c1c1e',
  surfaceAlt: '#262628',
  text: '#e4e4e7',
  textSecondary: '#a1a1aa',
  textInverse: '#121212',
  success: '#34d399',
  error: '#f87171',
  warning: '#fbbf24',
  info: '#60a5fa',
  border: '#333335',
  divider: '#444447',
  overlay: 'rgba(0,0,0,0.8)',
  shimmer: ['#333335', '#444447', '#333335'],
};

// ---------------------------------------------------------------------------
// Spacing system (4px base unit)
// ---------------------------------------------------------------------------

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const typography = {
  h1: { fontSize: 28, fontWeight: '800' as const, lineHeight: 36 },
  h2: { fontSize: 22, fontWeight: '700' as const, lineHeight: 28 },
  h3: { fontSize: 18, fontWeight: '700' as const, lineHeight: 24 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22 },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 16 },
  label: { fontSize: 13, fontWeight: '600' as const, lineHeight: 18 },
};

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

export interface ThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
  spacing: typeof spacing;
  borderRadius: typeof borderRadius;
  typography: typeof typography;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: lightColors,
  isDark: false,
  spacing,
  borderRadius,
  typography,
});

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [isDark, setIsDark] = useState(systemScheme === 'dark');

  useEffect(() => {
    setIsDark(systemScheme === 'dark');
  }, [systemScheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: isDark ? darkColors : lightColors,
      isDark,
      spacing,
      borderRadius,
      typography,
    }),
    [isDark],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
