'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { ColorMode, ConfidenceLevel, NmsLevel, ThemeVariant } from '@/lib/types';

// ── NMS preset values ──────────────────────────────────────────────────────
export const NMS_VALUES: Record<NmsLevel, number> = {
  light:      0.65,
  standard:   0.45,
  aggressive: 0.25,
};

// ── Context shape ─────────────────────────────────────────────────────────
interface ThemeCtx {
  colorMode:    ColorMode;
  variant:      ThemeVariant;
  isDark:       boolean;
  ttsEnabled:   boolean;
  confidenceLevel: ConfidenceLevel;
  nmsLevel:     NmsLevel;

  setColorMode: (m: ColorMode)       => void;
  setVariant:   (v: ThemeVariant)    => void;
  setTts:       (v: boolean)         => void;
  setConfidence:(l: ConfidenceLevel) => void;
  setNms:       (l: NmsLevel)        => void;
}

const Ctx = createContext<ThemeCtx | null>(null);

export function useTheme(): ThemeCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}

// ── Helpers ────────────────────────────────────────────────────────────────
function resolveIsDark(mode: ColorMode): boolean {
  if (mode === 'dark')  return true;
  if (mode === 'light') return false;
  if (typeof window !== 'undefined')
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  return false;
}

function applyClasses(isDark: boolean, variant: ThemeVariant) {
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.classList.remove('theme-ocean', 'theme-midnight', 'theme-slate');
  root.classList.add(`theme-${variant}`);
}

function read<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback) as T; }
  catch { return fallback; }
}

function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

// ── Provider ───────────────────────────────────────────────────────────────
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [colorMode, _setColorMode]    = useState<ColorMode>('light');
  const [variant,   _setVariant]      = useState<ThemeVariant>('ocean');
  const [isDark,    setIsDark]        = useState(false);
  const [ttsEnabled, _setTts]         = useState(false);
  const [confidenceLevel, _setConf]   = useState<ConfidenceLevel>('medium');
  const [nmsLevel, _setNms]           = useState<NmsLevel>('standard');
  const [mounted,  setMounted]        = useState(false);

  // Hydrate from localStorage on mount — default to 'light' (not 'system')
  useEffect(() => {
    const mode = read<ColorMode>('braille:colorMode', 'light');
    const vari = read<ThemeVariant>('braille:variant', 'ocean');
    const tts  = read<boolean>('braille:tts', false);
    const conf = read<ConfidenceLevel>('braille:confidence', 'medium');
    const nms  = read<NmsLevel>('braille:nms', 'standard');

    _setColorMode(mode);
    _setVariant(vari);
    _setTts(tts);
    _setConf(conf);
    _setNms(nms);

    const dark = resolveIsDark(mode);
    setIsDark(dark);
    applyClasses(dark, vari);
    setMounted(true);
  }, []);

  // System scheme changes
  useEffect(() => {
    if (!mounted || colorMode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      setIsDark(e.matches);
      applyClasses(e.matches, variant);
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [mounted, colorMode, variant]);

  const setColorMode = useCallback((m: ColorMode) => {
    _setColorMode(m);
    write('braille:colorMode', m);
    const dark = resolveIsDark(m);
    setIsDark(dark);
    applyClasses(dark, variant);
  }, [variant]);

  const setVariant = useCallback((v: ThemeVariant) => {
    _setVariant(v);
    write('braille:variant', v);
    applyClasses(isDark, v);
  }, [isDark]);

  const setTts = useCallback((v: boolean) => {
    _setTts(v); write('braille:tts', v);
  }, []);

  const setConfidence = useCallback((l: ConfidenceLevel) => {
    _setConf(l); write('braille:confidence', l);
  }, []);

  const setNms = useCallback((l: NmsLevel) => {
    _setNms(l); write('braille:nms', l);
  }, []);

  if (!mounted) return null; // avoid hydration mismatch

  return (
    <Ctx.Provider value={{
      colorMode, variant, isDark,
      ttsEnabled, confidenceLevel, nmsLevel,
      setColorMode, setVariant, setTts, setConfidence, setNms,
    }}>
      {children}
    </Ctx.Provider>
  );
}
