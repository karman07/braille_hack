import type { ApiDetection } from './types';

/** Group flat sorted detections (from the API) into text lines. */
export function detectionsToLines(detections: ApiDetection[]): string[] {
  if (detections.length === 0) return [];

  const nonSpace = detections.filter((d) => d.char !== ' ');
  if (nonSpace.length === 0) return [];

  const avgH = nonSpace.reduce((s, d) => s + (d.y2 - d.y1), 0) / nonSpace.length;
  const lineThresh = avgH * 0.6;

  // The API returns detections already sorted in reading order (top-to-bottom then
  // left-to-right within each line). Walk through them and detect line breaks.
  const lines: string[] = [];
  let currentLine = '';
  let anchorCY = -1;

  for (const det of detections) {
    const cy = (det.y1 + det.y2) / 2;
    if (anchorCY < 0 || Math.abs(cy - anchorCY) <= lineThresh) {
      currentLine += det.char;
      if (anchorCY < 0) anchorCY = cy;
    } else {
      const trimmed = currentLine.trim();
      if (trimmed) lines.push(trimmed);
      currentLine = det.char;
      anchorCY = cy;
    }
  }

  const last = currentLine.trim();
  if (last) lines.push(last);

  return lines;
}

/** Apply a confidence threshold to filter detections (client-side). */
export function filterByConfidence(
  detections: ApiDetection[],
  level: 'low' | 'medium' | 'high',
): ApiDetection[] {
  const thresholds = { low: 0.25, medium: 0.35, high: 0.5 } as const;
  const t = thresholds[level];
  // Keep spaces always (they have score=1.0 from the server); filter others.
  return detections.filter((d) => d.char === ' ' || d.score >= t);
}
