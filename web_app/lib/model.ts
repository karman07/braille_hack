/**
 * lib/model.ts
 * In-browser YOLO11n Braille detection using ONNX Runtime Web.
 *
 * Pipeline (mirrors braille-app/src/utils/imageUtils.ts exactly):
 *  1. Draw image on 800×800 canvas with letterbox gray(114) padding
 *  2. Read pixels → Float32 CHW tensor, values in [0, 1]
 *  3. Run ONNX session (wasm backend)
 *  4. Parse output [1, 71, 13125]:  4 bbox coords + 67 class scores
 *  5. Filter by confidence, apply NMS, sort reading order, infer spaces
 *
 * Client-side only — never imported server-side.
 */

// Use the WASM-only subpath — never loads JSEP/WebGPU, avoids the
// "Failed to fetch ort-wasm-simd-threaded.jsep.mjs" error entirely.
import type { InferenceSession } from 'onnxruntime-web';
import { CHAR_MAP, CLASS_NAMES, IDX_TO_CLASS } from './brailleLookup';

// ── Constants matching the ONNX export ────────────────────────────────────
const MODEL_SIZE  = 800;
const NUM_ANCHORS = 13125; // 100² + 50² + 25²  (strides 8/16/32)
const NUM_CLASSES = CLASS_NAMES.length; // 67
const BBOX_COLS   = 4;
const PAD_VALUE   = 114;  // YOLO letterbox gray fill

// ── Public types ──────────────────────────────────────────────────────────
export interface LetterboxInfo {
  scale: number;
  offX:  number;
  offY:  number;
}

export interface Detection {
  x1: number; y1: number; x2: number; y2: number;
  cx: number; cy: number;
  score:     number;
  classIdx:  number;
  className: string;
  char:      string;
  lineIndex: number;
}

export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

// ── Singleton session ─────────────────────────────────────────────────────
let _session: InferenceSession | null = null;
let _loading: Promise<InferenceSession> | null = null;

export async function getSession(): Promise<InferenceSession> {
  if (_session) return _session;
  if (_loading) return _loading;

  _loading = (async () => {
    // 'onnxruntime-web/wasm' is the WASM-only bundle:
    //   - No JSEP (WebGPU) code loaded → no fetch of ort-wasm-simd-threaded.jsep.mjs
    //   - Bundles into ort.wasm.bundle.min.mjs at build time
    //   - At runtime dynamically imports:
    //       /ort-wasm/ort-wasm-simd-threaded.mjs  (glue)  ← copied to public
    //       /ort-wasm/ort-wasm-simd-threaded.wasm          ← copied to public
    const ort = await import('onnxruntime-web/wasm');

    // Point ORT to our local /ort-wasm/ directory for the glue + WASM binary.
    ort.env.wasm.wasmPaths = '/ort-wasm/';

    // Always use 1 thread — avoids SharedArrayBuffer / COOP/COEP header requirement.
    // The model is small (10 MB) so single-thread inference is fast enough.
    ort.env.wasm.numThreads = 1;

    _session = await ort.InferenceSession.create('/model/best.onnx', {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    return _session;
  })();

  try {
    _session = await _loading;
    return _session;
  } finally {
    _loading = null;
  }
}

// ── Canvas preprocessing (mirrors imageUtils.ts) ──────────────────────────
export interface PreprocessResult {
  tensor:    Float32Array;
  letterbox: LetterboxInfo;
  origW:     number;
  origH:     number;
}

export function preprocessImage(img: HTMLImageElement): PreprocessResult {
  const origW = img.naturalWidth;
  const origH = img.naturalHeight;

  const scale = Math.min(MODEL_SIZE / origW, MODEL_SIZE / origH);
  const newW  = Math.round(origW * scale);
  const newH  = Math.round(origH * scale);
  const offX  = Math.floor((MODEL_SIZE - newW) / 2);
  const offY  = Math.floor((MODEL_SIZE - newH) / 2);

  // Draw into 800×800 canvas with letterbox fill
  const canvas = document.createElement('canvas');
  canvas.width = MODEL_SIZE;
  canvas.height = MODEL_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  // Gray fill (114, 114, 114) — same as YOLO training pipeline
  ctx.fillStyle = `rgb(${PAD_VALUE},${PAD_VALUE},${PAD_VALUE})`;
  ctx.fillRect(0, 0, MODEL_SIZE, MODEL_SIZE);
  ctx.drawImage(img, offX, offY, newW, newH);

  const { data: px } = ctx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE);

  // Build float32 CHW tensor [3, 800, 800]
  const hw     = MODEL_SIZE * MODEL_SIZE;
  const tensor = new Float32Array(3 * hw);
  const padF   = PAD_VALUE / 255;

  // Blit letterbox area; padded area stays at padF (from fill(padF) equivalent below)
  tensor.fill(padF); // pre-fill with gray
  for (let y = 0; y < newH; y++) {
    for (let x = 0; x < newW; x++) {
      const srcI = ((y + offY) * MODEL_SIZE + (x + offX)) * 4;
      const dstI = (y + offY) * MODEL_SIZE + (x + offX);
      tensor[0 * hw + dstI] = px[srcI    ] / 255; // R
      tensor[1 * hw + dstI] = px[srcI + 1] / 255; // G
      tensor[2 * hw + dstI] = px[srcI + 2] / 255; // B
    }
  }

  return { tensor, letterbox: { scale, offX, offY }, origW, origH };
}

// ── NMS ───────────────────────────────────────────────────────────────────
function iou(a: Detection, b: Detection): number {
  const xi1 = Math.max(a.x1, b.x1), yi1 = Math.max(a.y1, b.y1);
  const xi2 = Math.min(a.x2, b.x2), yi2 = Math.min(a.y2, b.y2);
  const inter = Math.max(0, xi2 - xi1) * Math.max(0, yi2 - yi1);
  if (inter === 0) return 0;
  return inter / ((a.x2-a.x1)*(a.y2-a.y1) + (b.x2-b.x1)*(b.y2-b.y1) - inter);
}

function nms(dets: Detection[], iouThresh: number): Detection[] {
  const sorted = [...dets].sort((a, b) => b.score - a.score);
  const keep: Detection[] = [];
  const suppressed = new Set<number>();
  for (let i = 0; i < sorted.length; i++) {
    if (suppressed.has(i)) continue;
    keep.push(sorted[i]);
    for (let j = i + 1; j < sorted.length; j++) {
      if (!suppressed.has(j) && iou(sorted[i], sorted[j]) > iouThresh)
        suppressed.add(j);
    }
  }
  return keep;
}

// ── Reading order + space inference ──────────────────────────────────────
function sortReadingOrder(dets: Detection[], lineHeightFactor = 0.6): Detection[] {
  if (dets.length === 0) return [];
  const avgH = dets.reduce((s, d) => s + (d.y2 - d.y1), 0) / dets.length;
  const lineThresh = avgH * lineHeightFactor;

  const sortedByCY = [...dets].sort((a, b) => a.cy - b.cy);
  const lines: Detection[][] = [];
  for (const det of sortedByCY) {
    const line = lines.find(l => Math.abs(l[0].cy - det.cy) < lineThresh);
    if (line) line.push(det);
    else lines.push([det]);
  }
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

// ── Output parser (mirrors mobile's parseYoloOutput exactly) ─────────────
export function parseYoloOutput(
  data: Float32Array,
  origW: number,
  origH: number,
  confThreshold: number,
  iouThreshold:  number,
  letterbox:     LetterboxInfo,
): Detection[] {
  const raw: Detection[] = [];

  const contentX2 = letterbox.offX + Math.round(origW * letterbox.scale);
  const contentY2 = letterbox.offY + Math.round(origH * letterbox.scale);

  for (let i = 0; i < NUM_ANCHORS; i++) {
    // Find best class
    let maxScore = -1, maxIdx = 0;
    for (let c = 0; c < NUM_CLASSES; c++) {
      const score = data[(BBOX_COLS + c) * NUM_ANCHORS + i];
      if (score > maxScore) { maxScore = score; maxIdx = c; }
    }
    if (maxScore < confThreshold) continue;

    // Bbox center/size in 800×800 model space
    const mcx = data[0 * NUM_ANCHORS + i];
    const mcy = data[1 * NUM_ANCHORS + i];
    const mw  = data[2 * NUM_ANCHORS + i];
    const mh  = data[3 * NUM_ANCHORS + i];

    // Discard detections whose center falls in the gray letterbox padding
    if (mcx < letterbox.offX || mcx > contentX2 ||
        mcy < letterbox.offY || mcy > contentY2) continue;

    // Un-letterbox: model coords → original image pixel coords
    const x1 = (mcx - mw / 2 - letterbox.offX) / letterbox.scale;
    const y1 = (mcy - mh / 2 - letterbox.offY) / letterbox.scale;
    const x2 = (mcx + mw / 2 - letterbox.offX) / letterbox.scale;
    const y2 = (mcy + mh / 2 - letterbox.offY) / letterbox.scale;

    if (x2 <= x1 || y2 <= y1 || x1 < 0 || y1 < 0) continue;

    const className = IDX_TO_CLASS[maxIdx] ?? 'unknown';
    raw.push({
      x1, y1, x2, y2,
      cx: (x1 + x2) / 2,
      cy: (y1 + y2) / 2,
      score: maxScore,
      classIdx: maxIdx,
      className,
      char: CHAR_MAP[className] ?? '?',
      lineIndex: 0,
    });
  }

  const kept   = nms(raw, iouThreshold);
  const sorted = sortReadingOrder(kept);
  return inferSpaces(sorted);
}

// ── Crop-based preprocessing (for zoom / region inference) ───────────────
export interface CropRect {
  x: number; // top-left x in original image pixels
  y: number; // top-left y in original image pixels
  w: number; // width  in original image pixels
  h: number; // height in original image pixels
}

export function preprocessCrop(
  img: HTMLImageElement,
  crop: CropRect,
  enhanceContrast = false,
): PreprocessResult {
  const scale = Math.min(MODEL_SIZE / crop.w, MODEL_SIZE / crop.h);
  const newW  = Math.round(crop.w * scale);
  const newH  = Math.round(crop.h * scale);
  const offX  = Math.floor((MODEL_SIZE - newW) / 2);
  const offY  = Math.floor((MODEL_SIZE - newH) / 2);

  const canvas = document.createElement('canvas');
  canvas.width  = MODEL_SIZE;
  canvas.height = MODEL_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  ctx.fillStyle = `rgb(${PAD_VALUE},${PAD_VALUE},${PAD_VALUE})`;
  ctx.fillRect(0, 0, MODEL_SIZE, MODEL_SIZE);

  // Boost contrast/brightness on zoomed crops to compensate for magnification blur
  if (enhanceContrast) ctx.filter = 'contrast(1.12) brightness(1.06)';
  ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, offX, offY, newW, newH);
  if (enhanceContrast) ctx.filter = 'none';

  const { data: px } = ctx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE);
  const hw     = MODEL_SIZE * MODEL_SIZE;
  const tensor = new Float32Array(3 * hw);
  const padF   = PAD_VALUE / 255;
  tensor.fill(padF);
  for (let y = 0; y < newH; y++) {
    for (let x = 0; x < newW; x++) {
      const srcI = ((y + offY) * MODEL_SIZE + (x + offX)) * 4;
      const dstI  = (y + offY) * MODEL_SIZE + (x + offX);
      tensor[0 * hw + dstI] = px[srcI    ] / 255;
      tensor[1 * hw + dstI] = px[srcI + 1] / 255;
      tensor[2 * hw + dstI] = px[srcI + 2] / 255;
    }
  }
  return { tensor, letterbox: { scale, offX, offY }, origW: crop.w, origH: crop.h };
}

// Run inference on a sub-region; detections are returned in full-image coordinates
export async function runInferenceOnCrop(
  img: HTMLImageElement,
  crop: CropRect,
  confThreshold = 0.3,
  iouThreshold  = 0.45,
): Promise<{ detections: Detection[]; processingMs: number }> {
  const ort     = await import('onnxruntime-web/wasm');
  const session = await getSession();

  const t0 = performance.now();

  // Apply contrast boost when the crop is less than 2/3 of the image width (zoom > 1.5×)
  const enhance = img.naturalWidth / crop.w > 1.5;
  const { tensor, letterbox, origW, origH } = preprocessCrop(img, crop, enhance);

  const inputName   = session.inputNames[0];
  const inputTensor = new ort.Tensor('float32', tensor, [1, 3, MODEL_SIZE, MODEL_SIZE]);
  const results     = await session.run({ [inputName]: inputTensor });
  const outputName  = session.outputNames[0];
  const outputData  = results[outputName].data as Float32Array;

  // Parse in crop-local coords then shift to full-image coords
  const local = parseYoloOutput(outputData, origW, origH, confThreshold, iouThreshold, letterbox);
  const detections = local.map(d => ({
    ...d,
    x1: crop.x + d.x1, y1: crop.y + d.y1,
    x2: crop.x + d.x2, y2: crop.y + d.y2,
    cx: crop.x + d.cx, cy: crop.y + d.cy,
  }));

  return { detections, processingMs: Math.round(performance.now() - t0) };
}

// ── Main inference entry point ────────────────────────────────────────────
export async function runInference(
  img: HTMLImageElement,
  confThreshold = 0.3,
  iouThreshold  = 0.45,
): Promise<{ detections: Detection[]; processingMs: number }> {
  // Re-use the same import so the session+ort are always initialised together
  const ort     = await import('onnxruntime-web/wasm');
  const session = await getSession();

  const t0 = performance.now();
  const { tensor, letterbox, origW, origH } = preprocessImage(img);

  const inputName   = session.inputNames[0];
  const inputTensor = new ort.Tensor('float32', tensor, [1, 3, MODEL_SIZE, MODEL_SIZE]);
  const results     = await session.run({ [inputName]: inputTensor });
  const outputName  = session.outputNames[0];
  const outputData  = results[outputName].data as Float32Array;

  const detections  = parseYoloOutput(outputData, origW, origH, confThreshold, iouThreshold, letterbox);
  const processingMs = Math.round(performance.now() - t0);

  return { detections, processingMs };
}

// ── Text helpers (mirrors mobile's detectionsToLines) ─────────────────────
export function detectionsToLines(dets: Detection[]): string[] {
  if (dets.length === 0) return [];
  const maxLine = dets.reduce((m, d) => Math.max(m, d.lineIndex), 0);
  const lines: string[] = [];
  for (let li = 0; li <= maxLine; li++) {
    const text = dets.filter(d => d.lineIndex === li).map(d => d.char).join('');
    if (text.trim().length > 0) lines.push(text);
  }
  return lines;
}

export function filterByConf(
  dets: Detection[],
  level: 'low' | 'medium' | 'high',
): Detection[] {
  const t = { low: 0.25, medium: 0.35, high: 0.50 } as const;
  return dets.filter(d => d.char === ' ' || d.score >= t[level]);
}
