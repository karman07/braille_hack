/**
 * ModelContext — loads ONNX model in-app via onnxruntime-react-native.
 *
 * Expo Go crash fix:
 *   onnxruntime calls global.ortJsiBinding.install() at module-eval time,
 *   which crashes if the native module isn't linked (Expo Go).
 *   We guard with Constants.appOwnership: if 'expo' → skip import entirely.
 *   Dev builds (appOwnership 'guest') and standalone builds get full inference.
 *
 * Build instructions for full inference:
 *   npx expo prebuild
 *   npx expo run:ios   (or run:android)
 */
import { Asset } from 'expo-asset';
import Constants, { AppOwnership } from 'expo-constants';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error' | 'demo';

interface ModelContextValue {
  status:   ModelStatus;
  progress: number;          // 0–1 while loading
  errorMsg: string | null;
  isDemo:   boolean;         // true in Expo Go — no native model
  run:      (input: Float32Array) => Promise<Float32Array | null>;
}

const IS_EXPO_GO = Constants.appOwnership === AppOwnership.Expo;

// Output spec for best.onnx: [1, 71, 13125] at 800×800
// 71 = 4 bbox + 40 class logits + 27 mask coefs (seg-style export)
export const MODEL_INPUT_SIZE = 800;
export const MODEL_NUM_CLASS  = 40;
export const MODEL_COL_OFFSET = 4;   // class scores start at col 4

const ModelContext = createContext<ModelContextValue>({
  status: 'idle', progress: 0, errorMsg: null, isDemo: IS_EXPO_GO,
  run: async () => null,
});

export function ModelProvider({ children }: { children: React.ReactNode }) {
  const [status,   setStatus]   = useState<ModelStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [errorMsg, setError]    = useState<string | null>(null);
  const sessionRef              = useRef<any>(null);

  useEffect(() => { loadModel(); }, []);

  async function loadModel() {
    if (IS_EXPO_GO) {
      // Never import ort — it would crash the app in Expo Go
      setStatus('demo');
      setProgress(1);
      return;
    }

    setStatus('loading');
    setProgress(0.1);
    try {
      const ort = await import('onnxruntime-react-native');
      setProgress(0.3);

      const asset = Asset.fromModule(require('@/assets/models/best.onnx'));
      await asset.downloadAsync();
      setProgress(0.6);

      if (!asset.localUri) throw new Error('Model asset URI is null');

      sessionRef.current = await ort.InferenceSession.create(asset.localUri, {
        executionProviders: ['cpu'],
      });
      setProgress(1);
      setStatus('ready');
    } catch (e: any) {
      setError(e?.message ?? 'Model load failed');
      setStatus('error');
      setProgress(1);
    }
  }

  const run = useCallback(async (input: Float32Array): Promise<Float32Array | null> => {
    if (!sessionRef.current || status !== 'ready') return null;
    try {
      const ort    = await import('onnxruntime-react-native');
      const tensor = new ort.Tensor('float32', input, [1, 3, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE]);
      const feeds  = { [sessionRef.current.inputNames[0]]: tensor };
      const result = await sessionRef.current.run(feeds);
      const out    = result[sessionRef.current.outputNames[0]];
      return out.data as Float32Array;
    } catch (e) {
      console.warn('Inference error:', e);
      return null;
    }
  }, [status]);

  return (
    <ModelContext.Provider value={{ status, progress, errorMsg, isDemo: IS_EXPO_GO || status === 'demo', run }}>
      {children}
    </ModelContext.Provider>
  );
}

export function useModel() { return useContext(ModelContext); }
