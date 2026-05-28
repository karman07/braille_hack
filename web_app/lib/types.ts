export interface ApiDetection {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  score: number;
  class_name: string;
  char: string;
}

export interface ScanResult {
  text: string;
  detections: ApiDetection[];
  processing_ms: number;
}

export interface ScanRecord {
  id: string;
  text: string;
  detections: ApiDetection[];
  imageDataUrl: string; // base64 data URL for display
  timestamp: number;
  processingMs: number;
  origW: number;
  origH: number;
}

export type ColorMode = 'light' | 'dark' | 'system';
export type ThemeVariant = 'ocean' | 'midnight' | 'slate';
export type ConfidenceLevel = 'low' | 'medium' | 'high';
export type NmsLevel = 'light' | 'standard' | 'aggressive';
