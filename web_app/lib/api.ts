import type { ScanResult } from './types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

/** Strip the "data:image/...;base64," prefix if present */
function stripPrefix(b64: string): string {
  const comma = b64.indexOf(',');
  return comma >= 0 ? b64.slice(comma + 1) : b64;
}

export async function scanImage(dataUrl: string): Promise<ScanResult> {
  const base64 = stripPrefix(dataUrl);
  const res = await fetch(`${API_URL}/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: base64 }),
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${msg}`);
  }
  return res.json() as Promise<ScanResult>;
}

export async function checkHealth(): Promise<{ ok: boolean; model?: string }> {
  try {
    const res = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    return { ok: true, model: data.model };
  } catch {
    return { ok: false };
  }
}
