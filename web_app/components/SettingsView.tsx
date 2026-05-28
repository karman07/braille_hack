'use client';

import {
  Check, CheckCircle2, ExternalLink,
  Loader2, Moon, Sun, SunMoon, Cpu,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { ColorMode, ConfidenceLevel, NmsLevel, ThemeVariant } from '@/lib/types';
import { NMS_VALUES, useTheme } from './ThemeProvider';

type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

// ── Braille dot patterns for "hello" preview ─────────────────────────────
const BRAILLE_PATTERNS: Record<string, boolean[]> = {
  h: [false, true, true, false, true, false],
  e: [true,  true, false, false, true, false],
  l: [true,  false, true, true,  false, false],
  o: [true,  false, true, true,  true, false],
};

function BrailleCell({ char, size = 28 }: { char: string; size?: number }) {
  const pattern = BRAILLE_PATTERNS[char] ?? Array(6).fill(false);
  const dot = Math.round(size * 0.22);
  const gap = Math.round(size * 0.18);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `${dot}px ${dot}px`, gap }} className="shrink-0">
      {pattern.map((on, i) => (
        <div key={i} style={{ width: dot, height: dot }}
          className={`rounded-full ${on ? 'bg-accent' : 'bg-border'}`}
        />
      ))}
    </div>
  );
}

// ── Section wrapper ───────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-surface overflow-hidden">
      <div className="px-4 pt-4 pb-2">
        <h2 className="text-[11px] font-bold uppercase tracking-widest text-txt-muted">{title}</h2>
      </div>
      <div className="divide-y divide-border">
        {children}
      </div>
    </div>
  );
}

// ── Toggle row ────────────────────────────────────────────────────────────
function ToggleRow({
  label, desc, value, onChange,
}: { label: string; desc: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between px-4 py-4 gap-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-txt">{label}</p>
        <p className="text-xs text-txt-muted mt-0.5">{desc}</p>
      </div>
      <button
        onClick={() => onChange(!value)}
        role="switch"
        aria-checked={value}
        className={`relative shrink-0 w-11 h-6 rounded-full transition-colors duration-200
          ${value ? 'bg-accent' : 'bg-border'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow
                          transition-transform duration-200
                          ${value ? 'translate-x-5' : 'translate-x-0'}`} />
      </button>
    </div>
  );
}

// ── About row ─────────────────────────────────────────────────────────────
function AboutRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-4 py-3 gap-4">
      <p className="text-sm text-txt-secondary">{label}</p>
      <p className="text-sm text-txt text-right font-medium max-w-[60%] truncate">{value}</p>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────
export default function SettingsView() {
  const {
    colorMode, variant, isDark, ttsEnabled, confidenceLevel, nmsLevel,
    setColorMode, setVariant, setTts, setConfidence, setNms,
  } = useTheme();

  const [modelStatus, setModelStatus] = useState<ModelStatus>('idle');
  const [modelError,  setModelError]  = useState('');

  useEffect(() => {
    setModelStatus('loading');
    import('@/lib/model').then(m => m.getSession()).then(() => {
      setModelStatus('ready');
    }).catch(err => {
      setModelStatus('error');
      setModelError(String(err));
    });
  }, []);

  // ── Color mode options ────────────────────────────────────────────────
  const COLOR_MODES: { id: ColorMode; label: string; desc: string; Icon: React.ElementType }[] = [
    { id: 'system', label: 'System', desc: 'Follow device', Icon: SunMoon },
    { id: 'light',  label: 'Light',  desc: 'Always light',  Icon: Sun    },
    { id: 'dark',   label: 'Dark',   desc: 'Always dark',   Icon: Moon   },
  ];

  // ── Theme variants ────────────────────────────────────────────────────
  const VARIANTS: { id: ThemeVariant; label: string; accent: string; accentLight: string }[] = [
    { id: 'ocean',    label: 'Ocean Blue', accent: '#2563EB', accentLight: '#DBEAFE' },
    { id: 'midnight', label: 'Midnight',   accent: '#4F46E5', accentLight: '#EDE9FE' },
    { id: 'slate',    label: 'Sky Slate',  accent: '#0EA5E9', accentLight: '#E0F2FE' },
  ];

  // ── Confidence levels ─────────────────────────────────────────────────
  const CONF_LEVELS: { id: ConfidenceLevel; label: string; value: string; desc: string }[] = [
    { id: 'low',    label: 'Dense',  value: '≥25%', desc: 'Many small chars' },
    { id: 'medium', label: 'Normal', value: '≥35%', desc: 'Default'          },
    { id: 'high',   label: 'Sparse', value: '≥50%', desc: 'High accuracy'    },
  ];

  // ── NMS levels ────────────────────────────────────────────────────────
  const NMS_LEVELS: { id: NmsLevel; label: string; value: string; desc: string }[] = [
    { id: 'light',      label: 'Light',    value: `${Math.round(NMS_VALUES.light * 100)}%`,      desc: 'Keep more boxes' },
    { id: 'standard',   label: 'Standard', value: `${Math.round(NMS_VALUES.standard * 100)}%`,   desc: 'Balanced'       },
    { id: 'aggressive', label: 'Strict',   value: `${Math.round(NMS_VALUES.aggressive * 100)}%`, desc: 'Fewer overlaps' },
  ];

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 md:px-8 md:py-8 space-y-5">

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-extrabold text-txt tracking-tight">Settings</h1>
        <p className="text-sm text-txt-muted mt-1">Appearance & preferences</p>
      </div>

      {/* ── Model Status ── */}
      <Section title="Model Status">
        <div className="flex items-center gap-3 px-4 py-4">
          <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            modelStatus === 'loading' ? 'bg-warning animate-pulse-dot' :
            modelStatus === 'ready'   ? 'bg-success' : 'bg-error'
          }`} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-txt">YOLO11n Braille</p>
            <p className={`text-xs mt-0.5 ${
              modelStatus === 'ready' ? 'text-success' :
              modelStatus === 'error' ? 'text-error' : 'text-txt-muted'
            }`}>
              {modelStatus === 'loading' ? 'Loading model (10 MB)…' :
               modelStatus === 'ready'   ? 'On-device · ONNX Runtime Web · Ready' :
               modelStatus === 'error'   ? `Load error: ${modelError}` : 'Not loaded'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-full bg-accent-light text-accent text-[11px] font-semibold">
            {modelStatus === 'loading' ? <Loader2 size={11} className="animate-spin-slow" /> :
             modelStatus === 'ready'   ? <CheckCircle2 size={11} /> : <Cpu size={11} />}
            {modelStatus === 'ready' ? '67 classes' : modelStatus === 'loading' ? 'loading' : 'error'}
          </div>
        </div>
      </Section>

      {/* ── Braille Preview ── */}
      <Section title="Braille Preview">
        <div className="px-4 py-4">
          <div className="flex items-end gap-4 flex-wrap">
            {['h','e','l','l','o'].map((c, i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <BrailleCell char={c} size={30} />
                <span className="text-xs text-txt-secondary font-medium">{c}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xl font-bold tracking-[0.18em]" style={{ color: 'var(--accent)' }}>
            hello
          </p>
        </div>
      </Section>

      {/* ── Appearance ── */}
      <Section title="Appearance">
        <div className="px-4 py-4 space-y-2">
          <p className="text-xs text-txt-muted mb-3">Color mode</p>
          <div className="flex gap-2">
            {COLOR_MODES.map(({ id, label, desc, Icon }) => {
              const active = colorMode === id;
              return (
                <button
                  key={id}
                  onClick={() => setColorMode(id)}
                  className={`flex-1 flex flex-col items-start gap-1.5 px-3 py-3 rounded-xl border-2 transition-all
                    ${active
                      ? 'border-accent bg-accent-light'
                      : 'border-border bg-surface hover:border-border-strong'}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <Icon size={16} className={active ? 'text-accent' : 'text-txt-muted'} />
                    {active && <Check size={14} className="text-accent" />}
                  </div>
                  <p className={`text-sm font-semibold ${active ? 'text-accent' : 'text-txt'}`}>{label}</p>
                  <p className="text-[11px] text-txt-muted">{desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      {/* ── Color Theme ── */}
      <Section title="Color Theme">
        <div className="px-4 py-4">
          <div className="flex gap-3">
            {VARIANTS.map(({ id, label, accent, accentLight }) => {
              const selected = variant === id;
              return (
                <button
                  key={id}
                  onClick={() => setVariant(id)}
                  className={`flex-1 flex flex-col gap-2 p-3 rounded-xl border-2 transition-all text-left
                    ${selected ? 'border-2' : 'border border-border hover:border-border-strong bg-surface'}`}
                  style={selected ? {
                    borderColor: accent,
                    background: isDark ? 'var(--surface-elevated)' : '#FFFFFF',
                  } : {}}
                >
                  {/* Accent dots */}
                  <div className="flex gap-1.5">
                    {[1, 0.6, 0.3].map((op, i) => (
                      <div key={i} style={{ background: accent, opacity: op }}
                        className="w-3 h-3 rounded-full" />
                    ))}
                  </div>
                  <p className="text-xs font-semibold text-txt leading-tight">{label}</p>
                  {selected && (
                    <span className="self-start px-2 py-0.5 rounded-md text-[10px] font-bold text-white"
                      style={{ background: accent }}>
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      {/* ── Detection Confidence ── */}
      <Section title="Detection Confidence">
        <div className="px-4 py-4 space-y-3">
          <p className="text-xs text-txt-muted">Higher = fewer but more accurate detections</p>
          <div className="flex gap-2">
            {CONF_LEVELS.map(({ id, label, value, desc }) => {
              const active = confidenceLevel === id;
              return (
                <button key={id} onClick={() => setConfidence(id)}
                  className={`flex-1 flex flex-col items-center gap-1 py-3 px-2 rounded-xl border-2 transition-all
                    ${active ? 'border-accent bg-accent text-white' : 'border-border bg-surface text-txt hover:border-border-strong'}`}
                >
                  <span className={`text-sm font-bold ${active ? 'text-white' : 'text-txt'}`}>{label}</span>
                  <span className={`text-xs font-semibold ${active ? 'text-white/80' : 'text-txt-muted'}`}>{value}</span>
                  <span className={`text-[10px] text-center ${active ? 'text-white/70' : 'text-txt-muted'}`}>{desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      {/* ── NMS Suppression ── */}
      <Section title="NMS Suppression">
        <div className="px-4 py-4 space-y-3">
          <p className="text-xs text-txt-muted">Controls how aggressively overlapping detections are merged</p>
          <div className="flex gap-2">
            {NMS_LEVELS.map(({ id, label, value, desc }) => {
              const active = nmsLevel === id;
              return (
                <button key={id} onClick={() => setNms(id)}
                  className={`flex-1 flex flex-col items-center gap-1 py-3 px-2 rounded-xl border-2 transition-all
                    ${active ? 'border-accent bg-accent text-white' : 'border-border bg-surface text-txt hover:border-border-strong'}`}
                >
                  <span className={`text-sm font-bold ${active ? 'text-white' : 'text-txt'}`}>{label}</span>
                  <span className={`text-xs font-semibold ${active ? 'text-white/80' : 'text-txt-muted'}`}>{value}</span>
                  <span className={`text-[10px] text-center ${active ? 'text-white/70' : 'text-txt-muted'}`}>{desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      {/* ── Accessibility ── */}
      <Section title="Accessibility">
        <ToggleRow
          label="Text-to-Speech"
          desc="Auto-read scan results aloud using Web Speech API"
          value={ttsEnabled}
          onChange={setTts}
        />
      </Section>

      {/* ── About ── */}
      <Section title="About">
        <AboutRow label="Model"    value="YOLO11n · ONNX Runtime Web" />
        <AboutRow label="Backend"  value="On-device · no server required" />
        <AboutRow label="Classes"  value="67 · a–z, A–Z, 0–9, Ñ, indicators" />
        <AboutRow label="Language" value="English Grade 1 Braille" />
        <AboutRow label="Version"  value="1.0.0" />
        <div className="flex items-center justify-between px-4 py-3 gap-4">
          <p className="text-sm text-txt-secondary">Source</p>
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-sm text-accent font-medium hover:underline"
          >
            GitHub <ExternalLink size={12} />
          </a>
        </div>
      </Section>

      <p className="text-center text-xs text-txt-muted pb-4">
        BrailleAI Web · Built with Next.js + YOLO11n
      </p>
    </div>
  );
}
