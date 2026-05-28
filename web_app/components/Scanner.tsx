'use client';

import {
  AlertCircle, Check, ChevronLeft, Copy, ImagePlus,
  Loader2, Share2, ScanLine, UploadCloud, Volume2, VolumeX, ZoomIn,
} from 'lucide-react';
import React, {
  useCallback, useEffect, useRef, useState,
} from 'react';
import type { Detection } from '@/lib/model';
import { NMS_VALUES, useTheme } from './ThemeProvider';

// ── NMS threshold map ─────────────────────────────────────────────────────
const CONF_THRESH: Record<'low' | 'medium' | 'high', number> = {
  low:    0.25,
  medium: 0.30,
  high:   0.45,
};

// ── Model status banner ───────────────────────────────────────────────────
type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

function ModelBanner({ status, error }: { status: ModelStatus; error?: string }) {
  if (status === 'ready') return null;
  return (
    <div className={`flex items-center gap-2 px-4 py-2 text-xs font-medium
      ${status === 'loading' ? 'bg-warning/10 text-warning border-b border-warning/20' :
        status === 'error'   ? 'bg-error/10 text-error border-b border-error/20' :
        'bg-surface-elevated text-txt-muted border-b border-border'}`}
    >
      {status === 'loading' && <Loader2 size={12} className="animate-spin-slow shrink-0" />}
      {status === 'error'   && <AlertCircle size={12} className="shrink-0" />}
      {status === 'idle'    && <ScanLine size={12} className="shrink-0" />}
      <span>
        {status === 'loading' ? 'Loading YOLO11n model (10 MB)…' :
         status === 'error'   ? `Model error: ${error ?? 'unknown'}` :
         'Model not loaded yet'}
      </span>
    </div>
  );
}

// ── Detection box overlay ─────────────────────────────────────────────────
interface ImgRect { x: number; y: number; w: number; h: number; }

function DetBox({ det, rect, origW, origH }: {
  det: Detection; rect: ImgRect; origW: number; origH: number;
}) {
  if (!origW || !origH || !rect.w) return null;
  const scaleX = rect.w / origW;
  const scaleY = rect.h / origH;
  const left   = rect.x + det.x1 * scaleX;
  const top    = rect.y + det.y1 * scaleY;
  const width  = (det.x2 - det.x1) * scaleX;
  const height = (det.y2 - det.y1) * scaleY;

  return (
    <div className="det-box absolute pointer-events-none" style={{ left, top, width, height }}>
      <div className="absolute inset-0 border-2 rounded"
           style={{ borderColor: 'var(--accent)' }} />
      {width > 14 && (
        <span className="absolute -top-5 left-0 text-[10px] font-bold leading-none
                         px-1 py-0.5 rounded text-accent-fg whitespace-nowrap"
              style={{ background: 'var(--accent)' }}>
          {det.char || det.className}
        </span>
      )}
    </div>
  );
}

// ── Upload zone ───────────────────────────────────────────────────────────
function UploadZone({ onFile }: { onFile: (file: File) => void }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) onFile(file);
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className={`
        relative flex flex-col items-center justify-center gap-5
        w-full max-w-xl mx-auto border-2 border-dashed rounded-2xl
        cursor-pointer select-none transition-all duration-200 py-16 px-8
        ${dragging
          ? 'border-accent bg-accent-light scale-[1.01]'
          : 'border-border hover:border-accent/60 hover:bg-surface-elevated'}
      `}
    >
      <input ref={inputRef} type="file" accept="image/*" className="sr-only"
             onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />

      <div className="relative">
        <div className="w-20 h-20 rounded-full bg-accent-light flex items-center justify-center">
          <UploadCloud size={36} className="text-accent" />
        </div>
        <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-accent
                        flex items-center justify-center border-2 border-bg">
          <ImagePlus size={12} className="text-accent-fg" />
        </div>
      </div>

      <div className="text-center space-y-1">
        <p className="text-lg font-bold text-txt">Drop your Braille image here</p>
        <p className="text-sm text-txt-muted">or click to browse — JPG, PNG, WEBP</p>
      </div>

      <div className="flex items-center gap-3">
        <div className="h-px w-16 bg-border" />
        <span className="text-xs text-txt-muted uppercase tracking-widest">or</span>
        <div className="h-px w-16 bg-border" />
      </div>

      <button type="button" onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
        className="px-6 py-2.5 rounded-xl bg-accent text-accent-fg text-sm font-semibold
                   hover:bg-accent-hover transition-colors duration-150 flex items-center gap-2">
        <UploadCloud size={16} />
        Browse files
      </button>
    </div>
  );
}

// ── Confidence chips ──────────────────────────────────────────────────────
const CONF_OPTS = [
  { id: 'low'    as const, label: 'Dense',  desc: '≥25%' },
  { id: 'medium' as const, label: 'Normal', desc: '≥30%' },
  { id: 'high'   as const, label: 'Sparse', desc: '≥45%' },
] as const;

function ConfChips({ value, onChange }: {
  value: 'low' | 'medium' | 'high';
  onChange: (v: 'low' | 'medium' | 'high') => void;
}) {
  return (
    <div className="flex gap-2 flex-wrap">
      {CONF_OPTS.map(({ id, label, desc }) => {
        const active = value === id;
        return (
          <button key={id} onClick={() => onChange(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5
              ${active
                ? 'bg-accent text-accent-fg'
                : 'bg-surface-elevated text-txt-muted hover:text-txt border border-border'}`}>
            {label}
            <span className={`font-normal ${active ? 'opacity-80' : 'opacity-60'}`}>{desc}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Line row ──────────────────────────────────────────────────────────────
function LineRow({ idx, text }: { idx: number; text: string }) {
  return (
    <div className="flex items-start gap-3 py-4 border-b border-border last:border-0 animate-fade-in">
      <span className="mt-1 min-w-[26px] h-6 px-1.5 rounded-full bg-accent-light
                       text-accent text-[11px] font-extrabold flex items-center justify-center shrink-0">
        {idx}
      </span>
      <p className="text-2xl font-medium leading-snug tracking-wide text-txt select-all break-all">
        {text}
      </p>
    </div>
  );
}

// ── Web Speech ────────────────────────────────────────────────────────────
function speak(text: string, onEnd: () => void) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = 0.88; u.pitch = 1;
  u.onend = onEnd; u.onerror = onEnd;
  window.speechSynthesis.speak(u);
}
function stopSpeak() {
  if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
}

// ── Main Scanner ──────────────────────────────────────────────────────────
export default function Scanner() {
  const { confidenceLevel, nmsLevel, ttsEnabled, setConfidence } = useTheme();

  // Model state
  const [modelStatus, setModelStatus] = useState<ModelStatus>('idle');
  const [modelError,  setModelError]  = useState('');

  // Image state
  const [imageUrl,     setImageUrl]     = useState('');
  const [origSize,     setOrigSize]     = useState({ w: 0, h: 0 });
  const [imgRect,      setImgRect]      = useState<ImgRect>({ x: 0, y: 0, w: 0, h: 0 });

  // Inference state
  const [scanning,     setScanning]     = useState(false);
  const [detections,   setDetections]   = useState<Detection[]>([]);
  const [processingMs, setProcessingMs] = useState(0);
  const [inferError,   setInferError]   = useState('');

  // UX state
  const [localConf, setLocalConf] = useState<'low'|'medium'|'high'>(confidenceLevel);
  const [speaking,  setSpeaking]  = useState(false);
  const [copied,    setCopied]    = useState(false);

  // Zoom / pan state
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panX,      setPanX]      = useState(0.5);
  const [panY,      setPanY]      = useState(0.5);

  // Refs
  const imgContainerRef = useRef<HTMLDivElement>(null);
  const imgRef          = useRef<HTMLImageElement>(null);
  const imgFileRef      = useRef<File | null>(null);
  const prevZoomRef     = useRef(1);

  // Sync local conf with global pref
  useEffect(() => { setLocalConf(confidenceLevel); }, [confidenceLevel]);

  // ── Pre-load the model as soon as the component mounts ────────────────
  useEffect(() => {
    let cancelled = false;
    setModelStatus('loading');
    import('@/lib/model').then(m => m.getSession()).then(() => {
      if (!cancelled) setModelStatus('ready');
    }).catch(err => {
      if (!cancelled) { setModelStatus('error'); setModelError(String(err)); }
    });
    return () => { cancelled = true; };
  }, []);

  // ── Filtered detections based on confidence level (synchronous) ──────────
  const filteredDets = React.useMemo(
    () => detections.filter(d => d.char === ' ' || d.score >= CONF_THRESH[localConf]),
    [detections, localConf],
  );

  // Group into lines (synchronous — same logic as mobile)
  const lines = React.useMemo(() => {
    if (filteredDets.length === 0) return [];
    const maxLine = filteredDets.reduce((m, d) => Math.max(m, d.lineIndex), 0);
    const result: string[] = [];
    for (let li = 0; li <= maxLine; li++) {
      const text = filteredDets.filter(d => d.lineIndex === li).map(d => d.char).join('');
      if (text.trim()) result.push(text);
    }
    return result;
  }, [filteredDets]);

  const hasText   = lines.length > 0;
  const charCount = filteredDets.filter(d => d.char !== ' ' && d.char !== '').length;
  const avgConf   = charCount > 0
    ? Math.round(filteredDets.filter(d => d.char !== ' ').reduce((s, d) => s + d.score, 0) / charCount * 100)
    : 0;

  // Crop rectangle in original image pixels when zoom > 1
  const cropRect = React.useMemo(() => {
    if (!origSize.w || !origSize.h || zoomLevel <= 1) return null;
    const cropW = origSize.w / zoomLevel;
    const cropH = origSize.h / zoomLevel;
    const cx    = panX * origSize.w;
    const cy    = panY * origSize.h;
    return {
      x: Math.max(0, Math.min(origSize.w - cropW, cx - cropW / 2)),
      y: Math.max(0, Math.min(origSize.h - cropH, cy - cropH / 2)),
      w: cropW,
      h: cropH,
    };
  }, [zoomLevel, panX, panY, origSize]);

  // Same rect mapped to display coordinates (inside the image container div)
  const cropDisplayRect = React.useMemo(() => {
    if (!cropRect || !imgRect.w) return null;
    const sx = imgRect.w / origSize.w;
    const sy = imgRect.h / origSize.h;
    return {
      left:   imgRect.x + cropRect.x * sx,
      top:    imgRect.y + cropRect.y * sy,
      width:  cropRect.w * sx,
      height: cropRect.h * sy,
    };
  }, [cropRect, imgRect, origSize]);

  // ── Run inference on the current image ────────────────────────────────
  const runInference = useCallback(async (img: HTMLImageElement) => {
    setScanning(true);
    setInferError('');
    try {
      const { runInference: run, filterByConf, detectionsToLines: toLines } =
        await import('@/lib/model');

      const { historyAdd } = await import('@/lib/history');

      const confT = CONF_THRESH[localConf];
      const iouT  = NMS_VALUES[nmsLevel];
      const { detections: dets, processingMs: ms } = await run(img, confT, iouT);

      setDetections(dets);
      setProcessingMs(ms);

      // Auto TTS
      if (ttsEnabled) {
        const text = toLines(dets).join('\n');
        if (text.trim()) { setSpeaking(true); speak(text, () => setSpeaking(false)); }
      }

      // Save to history
      if (imgFileRef.current) {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          historyAdd({
            text: toLines(dets).join('\n'),
            detections: dets.map(d => ({
              x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2,
              score: d.score, class_name: d.className, char: d.char,
            })),
            imageDataUrl: dataUrl,
            timestamp:    Date.now(),
            processingMs: ms,
            origW: img.naturalWidth,
            origH: img.naturalHeight,
          });
        };
        reader.readAsDataURL(imgFileRef.current);
      }
    } catch (err) {
      setInferError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  }, [localConf, nmsLevel, ttsEnabled]);

  // ── Run inference on the zoomed crop region ───────────────────────────
  const runCropInference = useCallback(async () => {
    const img = imgRef.current;
    if (!img || !cropRect) return;
    setScanning(true);
    setInferError('');
    try {
      const { runInferenceOnCrop, detectionsToLines: toLines } = await import('@/lib/model');
      const { historyAdd } = await import('@/lib/history');
      const confT = CONF_THRESH[localConf];
      const iouT  = NMS_VALUES[nmsLevel];
      const { detections: dets, processingMs: ms } = await runInferenceOnCrop(img, cropRect, confT, iouT);
      setDetections(dets);
      setProcessingMs(ms);
      if (ttsEnabled) {
        const text = toLines(dets).join('\n');
        if (text.trim()) { setSpeaking(true); speak(text, () => setSpeaking(false)); }
      }
      if (imgFileRef.current) {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          historyAdd({
            text: toLines(dets).join('\n'),
            detections: dets.map(d => ({ x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, score: d.score, class_name: d.className, char: d.char })),
            imageDataUrl: dataUrl,
            timestamp:    Date.now(),
            processingMs: ms,
            origW: img.naturalWidth,
            origH: img.naturalHeight,
          });
        };
        reader.readAsDataURL(imgFileRef.current);
      }
    } catch (err) {
      setInferError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  }, [cropRect, localConf, nmsLevel, ttsEnabled]);

  // ── File selected ─────────────────────────────────────────────────────
  const loadFile = useCallback(async (file: File) => {
    stopSpeak(); setSpeaking(false);
    imgFileRef.current = file;
    setImageUrl(URL.createObjectURL(file));
    setDetections([]);
    setInferError('');
    setImgRect({ x: 0, y: 0, w: 0, h: 0 });
    setProcessingMs(0);
    setZoomLevel(1); setPanX(0.5); setPanY(0.5);
  }, []);

  // ── Image element loaded → measure → run inference ────────────────────
  const handleImgLoad = useCallback(async () => {
    const img       = imgRef.current;
    const container = imgContainerRef.current;
    if (!img || !container) return;

    const naturalW = img.naturalWidth;
    const naturalH = img.naturalHeight;
    setOrigSize({ w: naturalW, h: naturalH });

    const cW = container.clientWidth;
    const cH = container.clientHeight;
    const scale = Math.min(cW / naturalW, cH / naturalH);
    const dispW = naturalW * scale;
    const dispH = naturalH * scale;
    setImgRect({ x: (cW - dispW) / 2, y: (cH - dispH) / 2, w: dispW, h: dispH });

    // Wait for model if still loading
    if (modelStatus !== 'ready') {
      try {
        const { getSession } = await import('@/lib/model');
        await getSession();
        setModelStatus('ready');
      } catch (err) {
        setModelStatus('error');
        setModelError(String(err));
        return;
      }
    }

    await runInference(img);
  }, [modelStatus, runInference]);

  // ── Re-run inference when confidence/NMS changes ──────────────────────
  const prevConf = useRef(localConf);
  const prevNms  = useRef(nmsLevel);
  useEffect(() => {
    if ((prevConf.current !== localConf || prevNms.current !== nmsLevel) && imageUrl && imgRef.current) {
      prevConf.current = localConf;
      prevNms.current  = nmsLevel;
      runInference(imgRef.current);
    }
  }, [localConf, nmsLevel, imageUrl, runInference]);

  // ── Re-run full inference when zoom resets to 1 ────────────────────────
  useEffect(() => {
    if (prevZoomRef.current > 1 && zoomLevel === 1 && imageUrl && imgRef.current) {
      runInference(imgRef.current);
    }
    prevZoomRef.current = zoomLevel;
  }, [zoomLevel, imageUrl, runInference]);

  // ── Click inside image container to re-center the crop ────────────────
  const handleContainerClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (zoomLevel <= 1 || !imgRect.w) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setPanX(Math.max(0, Math.min(1, (e.clientX - rect.left - imgRect.x) / imgRect.w)));
    setPanY(Math.max(0, Math.min(1, (e.clientY - rect.top  - imgRect.y) / imgRect.h)));
  }, [zoomLevel, imgRect]);

  // ── Actions ───────────────────────────────────────────────────────────
  function toggleSpeak() {
    if (speaking) { stopSpeak(); setSpeaking(false); return; }
    const text = lines.join('\n');
    if (!text) return;
    setSpeaking(true);
    speak(text, () => setSpeaking(false));
  }

  function copyText() {
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function shareText() {
    if (navigator.share) {
      try { await navigator.share({ title: 'BrailleAI scan', text: `BrailleAI:\n\n${lines.join('\n')}` }); }
      catch {}
    } else { copyText(); }
  }

  function reset() {
    stopSpeak(); setSpeaking(false);
    setImageUrl(''); setDetections([]);
    setInferError(''); setProcessingMs(0);
    imgFileRef.current = null;
    setZoomLevel(1); setPanX(0.5); setPanY(0.5);
  }

  // ── Upload state ──────────────────────────────────────────────────────
  if (!imageUrl) {
    return (
      <div className="flex flex-col h-full px-4 py-8 md:px-8 md:py-12 items-center">
        <ModelBanner status={modelStatus} error={modelError} />

        <div className="mb-10 text-center">
          <h1 className="text-3xl md:text-4xl font-extrabold text-txt mb-2 tracking-tight">
            Braille Vision Reader
          </h1>
          <p className="text-txt-secondary text-base max-w-md mx-auto">
            100% on-device — your image never leaves the browser.
          </p>
        </div>

        <UploadZone onFile={loadFile} />

        <div className="mt-10 flex flex-wrap gap-3 justify-center">
          {[
            { icon: '⚡', label: 'YOLO11n model' },
            { icon: '🔒', label: 'On-device · no server' },
            { icon: '🔤', label: '67 character classes' },
            { icon: '🔊', label: 'Text-to-speech' },
          ].map(({ icon, label }) => (
            <span key={label}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border
                         text-xs text-txt-secondary bg-surface font-medium">
              <span>{icon}</span>{label}
            </span>
          ))}
        </div>

        {/* Model loading status on landing */}
        {modelStatus !== 'ready' && (
          <div className="mt-8 flex items-center gap-2 text-xs text-txt-muted">
            {modelStatus === 'loading'
              ? <><Loader2 size={13} className="animate-spin-slow text-accent" /> Loading model in background…</>
              : modelStatus === 'error'
              ? <><AlertCircle size={13} className="text-error" /> Model failed to load — {modelError}</>
              : null}
          </div>
        )}
        {modelStatus === 'ready' && (
          <div className="mt-8 flex items-center gap-2 text-xs text-success">
            <div className="w-2 h-2 rounded-full bg-success" />
            Model ready
          </div>
        )}
      </div>
    );
  }

  // ── Result state ──────────────────────────────────────────────────────
  return (
    <div className="flex flex-col lg:flex-row h-full min-h-0">

      {/* ── Left: Image panel ─────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-[3] min-h-0">

        {/* Top bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-surface shrink-0">
          <button onClick={reset}
            className="flex items-center gap-1.5 text-sm font-semibold text-txt-secondary hover:text-txt transition-colors">
            <ChevronLeft size={18} />
            New Scan
          </button>
          <div className="flex items-center gap-2">
            {charCount > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-surface-elevated border border-border
                               text-[11px] font-semibold text-txt-secondary">
                {charCount} chars
              </span>
            )}
            {processingMs > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-surface-elevated border border-border
                               text-[11px] font-semibold text-txt-secondary">
                {processingMs}ms
              </span>
            )}
            {avgConf > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-surface-elevated border border-border
                               text-[11px] font-semibold text-txt-secondary">
                {avgConf}% avg
              </span>
            )}
          </div>
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-surface-elevated shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-widest text-txt-muted w-10 shrink-0">Zoom</span>
          <button
            onClick={() => { const v = Math.max(1, zoomLevel - 0.5); setZoomLevel(v); if (v === 1) { setPanX(0.5); setPanY(0.5); } }}
            disabled={zoomLevel <= 1}
            className="w-6 h-6 rounded flex items-center justify-center border border-border bg-surface text-txt-muted hover:text-txt transition-colors font-bold disabled:opacity-40 shrink-0 text-base leading-none">−</button>
          <input
            type="range" min={1} max={4} step={0.5} value={zoomLevel}
            onChange={e => { const v = Number(e.target.value); setZoomLevel(v); if (v === 1) { setPanX(0.5); setPanY(0.5); } }}
            className="flex-1 h-1 cursor-pointer accent-accent"
          />
          <button
            onClick={() => setZoomLevel(z => Math.min(4, z + 0.5))}
            disabled={zoomLevel >= 4}
            className="w-6 h-6 rounded flex items-center justify-center border border-border bg-surface text-txt-muted hover:text-txt transition-colors font-bold disabled:opacity-40 shrink-0 text-base leading-none">+</button>
          <span className="text-xs font-bold text-txt tabular-nums w-7 text-right shrink-0">{zoomLevel}×</span>
          {zoomLevel > 1 && (
            <button onClick={runCropInference} disabled={scanning}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-accent text-accent-fg
                         text-xs font-bold shrink-0 hover:bg-accent-hover disabled:opacity-50 transition-colors ml-1">
              <ZoomIn size={11} />
              Scan
            </button>
          )}
        </div>

        {/* Image container */}
        <div ref={imgContainerRef}
          className="relative flex-1 bg-[#0a0a0a] overflow-hidden"
          style={{ minHeight: '280px', maxHeight: '520px', cursor: zoomLevel > 1 ? 'crosshair' : 'default' }}
          onClick={handleContainerClick}>

          <img ref={imgRef} src={imageUrl} alt="Braille scan" onLoad={handleImgLoad}
            style={{
              position: 'absolute',
              left: imgRect.x, top: imgRect.y,
              width: imgRect.w || 'auto', height: imgRect.h || 'auto',
            }}
            className="block" />

          {/* Detection boxes */}
          {!scanning && detections.length > 0 && origSize.w > 0 && imgRect.w > 0 && (
            <div className="absolute inset-0 pointer-events-none">
              {filteredDets
                .filter(d => d.char !== ' ' && d.char !== '')
                .map((det, i) => (
                  <DetBox key={i} det={det} rect={imgRect} origW={origSize.w} origH={origSize.h} />
                ))}
            </div>
          )}

          {/* Zoom crop overlay — dims everything outside the crop window */}
          {zoomLevel > 1 && cropDisplayRect && !scanning && (
            <>
              <div
                className="absolute pointer-events-none"
                style={{
                  left:      cropDisplayRect.left,
                  top:       cropDisplayRect.top,
                  width:     cropDisplayRect.width,
                  height:    cropDisplayRect.height,
                  boxShadow: '0 0 0 9999px rgba(0,0,0,0.52)',
                  border:    '2px solid var(--accent)',
                  borderRadius: 4,
                  zIndex: 10,
                }}
              />
              <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5
                              px-3 py-1.5 rounded-full bg-black/70 text-white/80 text-xs font-medium
                              pointer-events-none select-none" style={{ zIndex: 11 }}>
                <ZoomIn size={11} />
                Click to move crop · {zoomLevel}× zoom · {Math.round(100 / zoomLevel)}% of image
              </div>
            </>
          )}

          {/* Scanning overlay */}
          {scanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/60 backdrop-blur-sm">
              <Loader2 size={40} className="text-accent animate-spin-slow" />
              <p className="text-white/90 text-sm font-semibold tracking-wide">Analysing Braille…</p>
            </div>
          )}

          {/* Change image */}
          {!scanning && (
            <label className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1.5
                              rounded-xl bg-black/60 text-white/80 text-xs font-medium
                              cursor-pointer hover:bg-black/80 transition-colors">
              <ImagePlus size={13} />
              Change image
              <input type="file" accept="image/*" className="sr-only"
                     onChange={(e) => { const f = e.target.files?.[0]; if (f) loadFile(f); }} />
            </label>
          )}
        </div>
      </div>

      {/* Vertical divider (desktop) */}
      <div className="hidden lg:block w-px bg-border shrink-0" />

      {/* ── Right: Results panel ──────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-[2] min-h-0 bg-surface">

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full"
              style={{ background: scanning ? 'var(--warning)' : hasText ? 'var(--success)' : 'var(--text-muted)' }} />
            <h2 className="text-sm font-bold text-txt">
              {scanning ? 'Reading Braille…' : hasText ? 'Detected Text' : 'No Text Found'}
            </h2>
          </div>
          <button onClick={toggleSpeak} disabled={!hasText} title={speaking ? 'Stop' : 'Read aloud'}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors
              ${speaking ? 'bg-accent text-accent-fg'
              : hasText  ? 'bg-accent-light text-accent hover:bg-accent hover:text-accent-fg'
              : 'bg-surface-elevated text-txt-muted cursor-not-allowed opacity-40'}`}>
            {speaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
        </div>

        {/* Confidence chips */}
        <div className="px-4 py-3 border-b border-border shrink-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-txt-muted mb-2">Detection Filter</p>
          <ConfChips value={localConf} onChange={(v) => { setLocalConf(v); setConfidence(v); }} />
        </div>

        {/* Inference error */}
        {inferError && (
          <div className="mx-4 mt-3 px-4 py-3 rounded-xl border border-error/30 bg-error/10 shrink-0">
            <p className="text-sm text-error font-medium">⚠ {inferError}</p>
          </div>
        )}

        {/* Text lines */}
        <div className="flex-1 overflow-y-auto">
          {scanning ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 size={24} className="text-accent animate-spin-slow" />
            </div>
          ) : hasText ? (
            <div className="px-4">
              {lines.map((line, i) => <LineRow key={i} idx={i + 1} text={line} />)}
            </div>
          ) : !inferError ? (
            <div className="flex flex-col items-center justify-center gap-3 h-40 px-6 text-center">
              <ScanLine size={36} className="text-txt-muted opacity-40" />
              <p className="text-sm text-txt-muted leading-relaxed">
                No Braille detected.
                <br />Try <strong>Dense</strong> mode or ensure the image is well-lit.
              </p>
            </div>
          ) : null}
        </div>

        {/* Action bar */}
        {hasText && !scanning && (
          <div className="flex gap-2 px-4 py-3 border-t border-border shrink-0">
            <button onClick={copyText}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl
                         bg-accent text-accent-fg text-sm font-semibold hover:bg-accent-hover transition-colors">
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button onClick={shareText}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl
                         bg-accent-light text-accent text-sm font-semibold border border-accent/20 hover:opacity-80">
              <Share2 size={15} />
              Share
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
