'use client';

import {
  Check, ChevronRight, Clock, Copy, Loader2, ScanLine,
  Search, Share2, Trash2, X, Zap,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { dateGroup, formatTime, historyClear, historyRemove, loadHistory } from '@/lib/history';
import { detectionsToLines } from '@/lib/inference';
import type { ScanRecord } from '@/lib/types';

// ── Detail drawer ─────────────────────────────────────────────────────────
function DetailDrawer({
  record, onClose, onDelete,
}: { record: ScanRecord; onClose: () => void; onDelete: () => void }) {
  const [copied, setCopied] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);

  const lines = detectionsToLines(record.detections);
  const charCount = record.detections.filter(d => d.char !== ' ' && d.char !== '').length;

  function copyText() {
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function shareText() {
    const text = lines.join('\n');
    if (navigator.share) {
      try { await navigator.share({ title: 'BrailleAI scan', text: `BrailleAI:\n\n${text}` }); }
      catch {}
    } else { copyText(); }
  }

  function confirmDelete() {
    if (window.confirm('Delete this scan from history?')) {
      onDelete();
      onClose();
    }
  }

  // Close on backdrop click
  function handleBackdrop(e: React.MouseEvent) {
    if (e.target === e.currentTarget) onClose();
  }

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      onClick={handleBackdrop}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center
                 bg-overlay animate-fade-in"
    >
      <div
        ref={drawerRef}
        className="relative w-full sm:max-w-lg bg-surface rounded-t-3xl sm:rounded-2xl
                   shadow-2xl overflow-hidden animate-scale-in max-h-[90vh] flex flex-col"
      >
        {/* Handle (mobile) */}
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        {/* Close btn */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-surface-elevated
                     flex items-center justify-center text-txt-muted hover:text-txt transition-colors z-10"
        >
          <X size={16} />
        </button>

        {/* Image */}
        <div className="relative w-full bg-[#0a0a0a] shrink-0" style={{ height: '200px' }}>
          {record.imageDataUrl ? (
            <img
              src={record.imageDataUrl}
              alt="Braille scan"
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-accent-light">
              <ScanLine size={48} className="text-accent opacity-40" />
            </div>
          )}
        </div>

        {/* Meta strip */}
        <div className="flex items-center gap-4 px-5 py-3 border-y border-border bg-surface-elevated shrink-0">
          <span className="flex items-center gap-1.5 text-xs text-txt-muted">
            <Clock size={12} />
            {formatTime(record.timestamp)}
          </span>
          {record.processingMs > 0 && (
            <span className="flex items-center gap-1.5 text-xs text-txt-muted">
              <Zap size={12} />
              {record.processingMs}ms
            </span>
          )}
          <span className="flex items-center gap-1.5 text-xs text-txt-muted">
            <ScanLine size={12} />
            {charCount} chars
          </span>
        </div>

        {/* Lines */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-0">
          {lines.length > 0 ? lines.map((line, i) => (
            <div key={i} className={`flex items-start gap-3 py-3
              ${i > 0 ? 'border-t border-border' : ''}`}>
              <span className="mt-0.5 min-w-[22px] h-5 rounded-full bg-accent-light
                               text-accent text-[10px] font-extrabold flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <p className="text-lg font-medium text-txt leading-snug select-all">{line}</p>
            </div>
          )) : (
            <p className="text-sm text-txt-muted text-center py-6">No text detected in this scan.</p>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-2 px-4 py-3 border-t border-border shrink-0">
          <button
            onClick={copyText}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl
                       bg-accent text-accent-fg text-sm font-semibold hover:bg-accent-hover transition-colors"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            onClick={shareText}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl
                       bg-accent-light text-accent text-sm font-semibold border border-accent/20 hover:opacity-80"
          >
            <Share2 size={15} />Share
          </button>
          <button
            onClick={confirmDelete}
            className="w-11 flex items-center justify-center rounded-xl
                       bg-error/10 text-error hover:bg-error/20 transition-colors"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── History card ──────────────────────────────────────────────────────────
function HistoryCard({ record, onPress }: { record: ScanRecord; onPress: () => void }) {
  const charCount = record.detections.filter(d => d.char !== ' ' && d.char !== '').length;
  const lines = record.text.split('\n').filter(l => l.trim());
  const preview = record.text.trim() || '(no text detected)';

  return (
    <button
      onClick={onPress}
      className="w-full flex items-center gap-3 p-3 rounded-2xl border border-border
                 bg-surface hover:bg-surface-elevated hover:border-border-strong
                 transition-all duration-150 text-left group"
    >
      {/* Thumbnail */}
      <div className="relative shrink-0">
        <div className="w-[72px] h-[72px] rounded-xl overflow-hidden bg-[#0a0a0a] flex items-center justify-center">
          {record.imageDataUrl ? (
            <img src={record.imageDataUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <ScanLine size={28} className="text-accent opacity-40" />
          )}
        </div>
        {lines.length > 1 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1
                           rounded-full bg-accent text-accent-fg text-[10px] font-extrabold
                           flex items-center justify-center">
            {lines.length}
          </span>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium leading-snug line-clamp-2 mb-1
          ${record.text.trim() ? 'text-txt' : 'text-txt-muted italic'}`}>
          {preview}
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="flex items-center gap-1 text-[11px] text-txt-muted">
            <Clock size={10} />
            {formatTime(record.timestamp)}
          </span>
          {charCount > 0 && (
            <>
              <span className="text-txt-muted text-[11px]">·</span>
              <span className="text-[11px] text-txt-muted">{charCount} chars</span>
            </>
          )}
          {record.processingMs > 0 && (
            <>
              <span className="text-txt-muted text-[11px]">·</span>
              <span className="text-[11px] text-txt-muted">{record.processingMs}ms</span>
            </>
          )}
        </div>
      </div>

      <ChevronRight size={16} className="text-txt-muted shrink-0 group-hover:text-txt transition-colors" />
    </button>
  );
}

// ── Group header ──────────────────────────────────────────────────────────
function GroupHeader({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 mt-6 mb-2 first:mt-0">
      <span className="text-[11px] font-bold uppercase tracking-widest text-txt-muted whitespace-nowrap">
        {label}
      </span>
      <div className="flex-1 h-px bg-border" />
    </div>
  );
}

// ── Main HistoryView ──────────────────────────────────────────────────────
export default function HistoryView() {
  const [history, setHistory] = useState<ScanRecord[]>([]);
  const [query,   setQuery]   = useState('');
  const [detail,  setDetail]  = useState<ScanRecord | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setHistory(loadHistory());
    setMounted(true);
  }, []);

  const filtered = query.trim()
    ? history.filter(r => r.text.toLowerCase().includes(query.toLowerCase()))
    : history;

  const totalChars = history.reduce(
    (s, r) => s + r.detections.filter(d => d.char !== ' ' && d.char !== '').length, 0,
  );

  // Build grouped list
  type Group = { label: string; records: ScanRecord[] };
  const groups: Group[] = [];
  let lastLabel = '';
  for (const r of filtered) {
    const label = dateGroup(r.timestamp);
    if (label !== lastLabel) {
      groups.push({ label, records: [] });
      lastLabel = label;
    }
    groups[groups.length - 1].records.push(r);
  }

  function handleDelete(id: string) {
    setHistory(historyRemove(id));
  }

  function confirmClear() {
    if (window.confirm('Delete all scan history?')) {
      historyClear();
      setHistory([]);
    }
  }

  if (!mounted) {
    return (
      <div className="flex items-center justify-center h-48">
        <Loader2 size={24} className="text-accent animate-spin-slow" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 md:px-8 md:py-8">

      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-txt tracking-tight">History</h1>
          <p className="text-sm text-txt-muted mt-1">
            {history.length} scan{history.length !== 1 ? 's' : ''} · {totalChars} total chars
          </p>
        </div>
        {history.length > 0 && (
          <button
            onClick={confirmClear}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-error text-sm
                       font-semibold border border-error/25 hover:bg-error/10 transition-colors"
          >
            <Trash2 size={14} />
            Clear all
          </button>
        )}
      </div>

      {/* Search */}
      {history.length > 0 && (
        <div className="relative mb-6">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search scans…"
            className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-surface border border-border
                       text-txt placeholder:text-txt-muted text-sm outline-none
                       focus:border-accent transition-colors"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-txt-muted hover:text-txt"
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}

      {/* Content */}
      {history.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-20 text-center animate-fade-in">
          <div className="w-20 h-20 rounded-full bg-accent-light flex items-center justify-center">
            <ScanLine size={36} className="text-accent opacity-60" />
          </div>
          <div>
            <p className="text-lg font-bold text-txt">No scans yet</p>
            <p className="text-sm text-txt-muted mt-1">
              Upload a Braille image on the Scan tab to get started.
            </p>
          </div>
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <Search size={36} className="text-txt-muted opacity-40" />
          <p className="text-sm text-txt-muted">No results for &quot;{query}&quot;</p>
        </div>
      ) : (
        <div className="space-y-2 animate-fade-in">
          {groups.map(({ label, records }) => (
            <React.Fragment key={label}>
              <GroupHeader label={label} />
              {records.map(r => (
                <HistoryCard key={r.id} record={r} onPress={() => setDetail(r)} />
              ))}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Detail drawer */}
      {detail && (
        <DetailDrawer
          record={detail}
          onClose={() => setDetail(null)}
          onDelete={() => handleDelete(detail.id)}
        />
      )}
    </div>
  );
}
