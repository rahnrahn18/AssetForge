export interface BoundingBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  label?: string;
}

export interface DetectedObject {
  id: string;
  box: BoundingBox;
  label: string;
  selected: boolean;
  base64?: string; // The extracted cropped image
}

export interface ProcessedAsset {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
}

export enum AppMode {
  EXTRACTOR = 'EXTRACTOR',
  SPRITESHEET = 'SPRITESHEET'
}

export enum ProcessingMode {
  ONLINE = 'ONLINE', // Uses Gemini API
  OFFLINE = 'OFFLINE' // Uses TensorFlow.js + Math
}

export enum ExportSize {
  ORIGINAL = 'Original',
  X32 = '32x32',
  X64 = '64x64',
  X128 = '128x128',
  X256 = '256x256'
}

export interface ProcessingOptions {
  removeBackground: boolean;
  useAI: boolean; // Renamed to "Smart Cut" in UI
  tolerance: number; 
  targetColor: string | null;
  smoothEdges: boolean; // New: Vector-like smoothing
}