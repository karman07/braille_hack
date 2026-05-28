import * as FileSystem from 'expo-file-system/legacy';
import { useCallback, useEffect, useState } from 'react';
import { Detection } from '@/utils/inference';

export interface ScanRecord {
  id:           string;
  text:         string;
  detections:   Detection[];
  imageUri:     string;
  timestamp:    number;
  processingMs: number;
}

const FILE_PATH  = `${FileSystem.documentDirectory}braille_history.json`;
const MAX_RECORDS = 50;

async function readFile(): Promise<ScanRecord[]> {
  try {
    const info = await FileSystem.getInfoAsync(FILE_PATH);
    if (!info.exists) return [];
    const raw = await FileSystem.readAsStringAsync(FILE_PATH);
    return JSON.parse(raw) as ScanRecord[];
  } catch {
    return [];
  }
}

async function writeFile(records: ScanRecord[]) {
  try {
    await FileSystem.writeAsStringAsync(FILE_PATH, JSON.stringify(records));
  } catch {}
}

export function useHistory() {
  const [history, setHistory] = useState<ScanRecord[]>([]);
  const [loaded,  setLoaded]  = useState(false);

  useEffect(() => {
    readFile().then(records => {
      setHistory(records);
      setLoaded(true);
    });
  }, []);

  const addRecord = useCallback((record: Omit<ScanRecord, 'id'>) => {
    setHistory(prev => {
      const next = [{ ...record, id: Date.now().toString() }, ...prev].slice(0, MAX_RECORDS);
      writeFile(next);
      return next;
    });
  }, []);

  const removeRecord = useCallback((id: string) => {
    setHistory(prev => {
      const next = prev.filter(r => r.id !== id);
      writeFile(next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    writeFile([]);
  }, []);

  return { history, loaded, addRecord, removeRecord, clearHistory };
}
