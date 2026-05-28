import { CHAR_MAP, CLASS_NAMES, IDX_TO_CLASS } from './brailleLookup';
import type { LetterboxInfo } from './imageUtils';

export interface Detection {
  x1: number; y1: number; x2: number; y2: number;
  cx: number; cy: number;
  score: number;
  classIdx: number;
  className: string;
  char: string;
  lineIndex: number;
}

export interface ScanResult {
  text: string;
  detections: Detection[];
  processingTimeMs: number;
}

// YOLO11n ONNX output: [1, 71, 13125]
//   71      = 4 bbox coords  +  67 class scores
//   13125   = 100² + 50² + 25²  (strides 8/16/32 at 800 px input)
//
// IMPORTANT: Ultralytics exports with simplify=True bake sigmoid into the graph.
// Class scores are already probabilities in [0, 1] — do NOT apply sigmoid again.
const NUM_ANCHORS = 13125;
const NUM_CLASSES = CLASS_NAMES.length; // 67
const BBOX_COLS   = 4;

function iou(a: Detection, b: Detection): number {
  const xi1 = Math.max(a.x1, b.x1), yi1 = Math.max(a.y1, b.y1);
  const xi2 = Math.min(a.x2, b.x2), yi2 = Math.min(a.y2, b.y2);
  const inter = Math.max(0, xi2 - xi1) * Math.max(0, yi2 - yi1);
  if (inter === 0) return 0;
  const areaA = (a.x2 - a.x1) * (a.y2 - a.y1);
  const areaB = (b.x2 - b.x1) * (b.y2 - b.y1);
  return inter / (areaA + areaB - inter);
}

function nms(dets: Detection[], iouThresh: number): Detection[] {
  const sorted = [...dets].sort((a, b) => b.score - a.score);
  const keep: Detection[] = [];
  const suppressed = new Set<number>();
  for (let i = 0; i < sorted.length; i++) {
    if (suppressed.has(i)) continue;
    keep.push(sorted[i]);
    for (let j = i + 1; j < sorted.length; j++) {
      if (!suppressed.has(j) && iou(sorted[i], sorted[j]) > iouThresh) {
        suppressed.add(j);
      }
    }
  }
  return keep;
}

function sortReadingOrder(dets: Detection[], lineHeightFactor = 0.6): Detection[] {
  if (dets.length === 0) return [];
  const avgH = dets.reduce((s, d) => s + (d.y2 - d.y1), 0) / dets.length;
  const lineThresh = avgH * lineHeightFactor;
  const sorted = [...dets].sort((a, b) => a.cy - b.cy);
  const lines: Detection[][] = [];
  for (const det of sorted) {
    const line = lines.find(l => Math.abs(l[0].cy - det.cy) < lineThresh);
    if (line) line.push(det);
    else lines.push([det]);
  }
  // Tag each detection with its line index
  return lines.flatMap((line, lineIdx) =>
    line.sort((a, b) => a.cx - b.cx).map(d => ({ ...d, lineIndex: lineIdx }))
  );
}

function inferSpaces(dets: Detection[], spaceMultiplier = 1.5): Detection[] {
  if (dets.length < 2) return dets;
  const avgW = dets.reduce((s, d) => s + (d.x2 - d.x1), 0) / dets.length;
  const spaceThresh = avgW * spaceMultiplier;
  const result: Detection[] = [];
  for (let i = 0; i < dets.length; i++) {
    result.push(dets[i]);
    // Only inject space within the same line
    if (
      i + 1 < dets.length &&
      dets[i].lineIndex === dets[i + 1].lineIndex &&
      dets[i + 1].x1 - dets[i].x2 > spaceThresh
    ) {
      result.push({ ...dets[i], char: ' ', className: 'space', classIdx: -1, score: 1 });
    }
  }
  return result;
}

/**
 * Parse YOLO11n output tensor [1, 71, 13125].
 * When letterbox is provided, coordinates are returned in original image space.
 * Without letterbox, coordinates are in 0–imgW × 0–imgH (stretched) space.
 */
export function parseYoloOutput(
  data: Float32Array,
  imgW: number,
  imgH: number,
  confThreshold = 0.25,
  iouThreshold  = 0.45,
  letterbox?: LetterboxInfo,
): Detection[] {
  const raw: Detection[] = [];

  // Content region inside the 800×800 letterboxed canvas
  const contentX2 = letterbox ? letterbox.offX + Math.round(imgW * letterbox.scale) : 800;
  const contentY2 = letterbox ? letterbox.offY + Math.round(imgH * letterbox.scale) : 800;

  for (let i = 0; i < NUM_ANCHORS; i++) {
    let maxScore = -1, maxIdx = 0;
    for (let c = 0; c < NUM_CLASSES; c++) {
      // Layout: [channel * NUM_ANCHORS + anchor]  (channels-first, already probability)
      const score = data[(BBOX_COLS + c) * NUM_ANCHORS + i];
      if (score > maxScore) { maxScore = score; maxIdx = c; }
    }
    if (maxScore < confThreshold) continue;

    // Bbox center/size in 800×800 model input space
    const mcx = data[0 * NUM_ANCHORS + i];
    const mcy = data[1 * NUM_ANCHORS + i];
    const mw  = data[2 * NUM_ANCHORS + i];
    const mh  = data[3 * NUM_ANCHORS + i];

    // Discard detections whose center falls in the gray letterbox padding
    if (letterbox) {
      if (mcx < letterbox.offX || mcx > contentX2 ||
          mcy < letterbox.offY || mcy > contentY2) continue;
    }

    let x1: number, y1: number, x2: number, y2: number;
    if (letterbox) {
      // Un-letterbox: model coords → original image pixel coords
      x1 = (mcx - mw / 2 - letterbox.offX) / letterbox.scale;
      y1 = (mcy - mh / 2 - letterbox.offY) / letterbox.scale;
      x2 = (mcx + mw / 2 - letterbox.offX) / letterbox.scale;
      y2 = (mcy + mh / 2 - letterbox.offY) / letterbox.scale;
    } else {
      // Legacy stretched mode
      x1 = (mcx - mw / 2) * imgW / 800;
      y1 = (mcy - mh / 2) * imgH / 800;
      x2 = (mcx + mw / 2) * imgW / 800;
      y2 = (mcy + mh / 2) * imgH / 800;
    }

    if (x2 <= x1 || y2 <= y1 || x1 < 0 || y1 < 0) continue;

    const className = IDX_TO_CLASS[maxIdx] ?? 'unknown';
    raw.push({
      x1, y1, x2, y2,
      cx: (x1 + x2) / 2, cy: (y1 + y2) / 2,
      score: maxScore, classIdx: maxIdx,
      className, char: CHAR_MAP[className] ?? '?',
      lineIndex: 0,
    });
  }

  const kept   = nms(raw, iouThreshold);
  const sorted = sortReadingOrder(kept);
  return inferSpaces(sorted);
}

/** Returns one string per visual line, skipping lines that are all-whitespace. */
export function detectionsToLines(dets: Detection[]): string[] {
  if (dets.length === 0) return [];
  const maxLine = dets.reduce((m, d) => Math.max(m, d.lineIndex), 0);
  const lines: string[] = [];
  for (let li = 0; li <= maxLine; li++) {
    const text = dets
      .filter(d => d.lineIndex === li)
      .map(d => d.char)
      .join('');
    if (text.trim().length > 0) lines.push(text);
  }
  return lines;
}

export function detectionsToText(dets: Detection[]): string {
  return detectionsToLines(dets).join('\n');
}
