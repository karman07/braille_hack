import type { ScanRecord } from './types';

const STORAGE_KEY = 'braille_web_history';
const MAX_RECORDS = 50;

export function loadHistory(): ScanRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ScanRecord[]) : [];
  } catch {
    return [];
  }
}

function persist(records: ScanRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {}
}

export function historyAdd(record: Omit<ScanRecord, 'id'>): ScanRecord[] {
  const prev = loadHistory();
  const next: ScanRecord[] = [
    { ...record, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
    ...prev,
  ].slice(0, MAX_RECORDS);
  persist(next);
  return next;
}

export function historyRemove(id: string): ScanRecord[] {
  const next = loadHistory().filter((r) => r.id !== id);
  persist(next);
  return next;
}

export function historyClear(): void {
  persist([]);
}

// ── Date grouping helpers ─────────────────────────────────────────────────────
export function dateGroup(ts: number): string {
  const now = new Date();
  const date = new Date(ts);
  const diffDays = Math.floor((now.getTime() - ts) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return 'This Week';
  if (date.getFullYear() === now.getFullYear())
    return date.toLocaleDateString('en-US', { month: 'long' });
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000)
    return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
