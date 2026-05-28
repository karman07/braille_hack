import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import { ColorMode, ThemeColors, ThemeVariant, Themes } from '@/constants/colors';

interface ThemeContextValue {
  colors:       ThemeColors;
  colorMode:    ColorMode;
  variant:      ThemeVariant;
  isDark:       boolean;
  setColorMode: (mode: ColorMode) => void;
  setVariant:   (variant: ThemeVariant) => void;
}

const ThemeContext = createContext<ThemeContextValue>({} as ThemeContextValue);

const KEY_MODE    = 'braille_color_mode';
const KEY_VARIANT = 'braille_variant';

async function store(key: string, value: string) {
  try { await SecureStore.setItemAsync(key, value); } catch {}
}
async function load(key: string): Promise<string | null> {
  try { return await SecureStore.getItemAsync(key); } catch { return null; }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [colorMode, setColorModeState] = useState<ColorMode>('system');
  const [variant, setVariantState]     = useState<ThemeVariant>('ocean');

  useEffect(() => {
    Promise.all([load(KEY_MODE), load(KEY_VARIANT)]).then(([mode, v]) => {
      if (mode) setColorModeState(mode as ColorMode);
      if (v)    setVariantState(v as ThemeVariant);
    });
  }, []);

  const setColorMode = useCallback((mode: ColorMode) => {
    setColorModeState(mode);
    store(KEY_MODE, mode);
  }, []);

  const setVariant = useCallback((v: ThemeVariant) => {
    setVariantState(v);
    store(KEY_VARIANT, v);
  }, []);

  const resolvedMode = colorMode === 'system'
    ? (systemScheme === 'dark' ? 'dark' : 'light')
    : colorMode;

  const isDark  = resolvedMode === 'dark';
  const colors  = Themes[variant][resolvedMode];

  return (
    <ThemeContext.Provider value={{ colors, colorMode, variant, isDark, setColorMode, setVariant }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeContext() {
  return useContext(ThemeContext);
}
