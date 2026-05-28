import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type ConfidenceLevel = 'low' | 'medium' | 'high';
export type NmsLevel        = 'light' | 'standard' | 'aggressive';

export const CONFIDENCE_VALUES: Record<ConfidenceLevel, number> = {
  low: 0.10, medium: 0.25, high: 0.40,
};
export const NMS_VALUES: Record<NmsLevel, number> = {
  light: 0.30, standard: 0.45, aggressive: 0.60,
};

interface PrefsValue {
  ttsEnabled:          boolean;
  hapticsEnabled:      boolean;
  confidenceLevel:     ConfidenceLevel;
  confidenceThreshold: number;
  nmsLevel:            NmsLevel;
  nmsThreshold:        number;
  setTts:              (v: boolean)          => void;
  setHaptics:          (v: boolean)          => void;
  setConfidence:       (l: ConfidenceLevel)  => void;
  setNms:              (l: NmsLevel)         => void;
}

const PrefsContext = createContext<PrefsValue>({
  ttsEnabled: true, hapticsEnabled: true,
  confidenceLevel: 'medium', confidenceThreshold: 0.25,
  nmsLevel: 'standard',      nmsThreshold: 0.45,
  setTts: () => {}, setHaptics: () => {}, setConfidence: () => {}, setNms: () => {},
});

const KEY_TTS  = 'braille_tts';
const KEY_HAP  = 'braille_haptics';
const KEY_CONF = 'braille_confidence';
const KEY_NMS  = 'braille_nms';

async function store(key: string, val: string) {
  try { await SecureStore.setItemAsync(key, val); } catch {}
}
async function load(key: string): Promise<string | null> {
  try { return await SecureStore.getItemAsync(key); } catch { return null; }
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [ttsEnabled,      setTtsState]  = useState(true);
  const [hapticsEnabled,  setHapState]  = useState(true);
  const [confidenceLevel, setConfState] = useState<ConfidenceLevel>('medium');
  const [nmsLevel,        setNmsState]  = useState<NmsLevel>('standard');

  useEffect(() => {
    Promise.all([load(KEY_TTS), load(KEY_HAP), load(KEY_CONF), load(KEY_NMS)])
      .then(([tts, hap, conf, nms]) => {
        if (tts  !== null) setTtsState(tts === 'true');
        if (hap  !== null) setHapState(hap === 'true');
        if (conf !== null && conf in CONFIDENCE_VALUES) setConfState(conf as ConfidenceLevel);
        if (nms  !== null && nms  in NMS_VALUES)        setNmsState(nms  as NmsLevel);
      });
  }, []);

  const setTts        = useCallback((v: boolean)         => { setTtsState(v);   store(KEY_TTS,  String(v)); }, []);
  const setHaptics    = useCallback((v: boolean)         => { setHapState(v);   store(KEY_HAP,  String(v)); }, []);
  const setConfidence = useCallback((l: ConfidenceLevel) => { setConfState(l);  store(KEY_CONF, l); }, []);
  const setNms        = useCallback((l: NmsLevel)        => { setNmsState(l);   store(KEY_NMS,  l); }, []);

  return (
    <PrefsContext.Provider value={{
      ttsEnabled, hapticsEnabled,
      confidenceLevel, confidenceThreshold: CONFIDENCE_VALUES[confidenceLevel],
      nmsLevel,        nmsThreshold:        NMS_VALUES[nmsLevel],
      setTts, setHaptics, setConfidence, setNms,
    }}>
      {children}
    </PrefsContext.Provider>
  );
}

export function usePreferences() { return useContext(PrefsContext); }
