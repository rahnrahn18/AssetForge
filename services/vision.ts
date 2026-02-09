import { BoundingBox } from "../types";
import { loadImage } from "./imageProcessor";

// Declare global types for TensorFlow.js loaded via CDN
declare global {
  interface Window {
    cocoSsd: any;
    tf: any;
  }
}

let model: any = null;

export const loadModel = async () => {
  if (model) return model;
  if (!window.cocoSsd) {
      console.warn("COCO-SSD not loaded yet.");
      return null;
  }
  
  try {
      model = await window.cocoSsd.load({
        base: 'lite_mobilenet_v2' 
      });
      return model;
  } catch (e) {
      console.error("Failed to load COCO-SSD", e);
      return null;
  }
};

/**
 * IMPROVED ALGORITHM: Background Difference Projection
 * Instead of checking for transparency, we check difference from the corner pixel (assumed BG).
 */
const detectBlobsByProjection = (imageData: ImageData, width: number, height: number): BoundingBox[] => {
  const data = imageData.data;
  const boxes: BoundingBox[] = [];
  
  // 1. Determine Background Color (Sample Top-Left corner)
  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];
  const bgA = data[3];

  const isBackground = (r: number, g: number, b: number, a: number) => {
      // If purely transparent
      if (a < 20) return true;
      // If we are checking against a solid color background
      if (bgA > 20) {
          const diff = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
          return diff < 40; // Tolerance
      }
      return false;
  };
  
  // 2. Build Binary Map (Content vs Background)
  const binaryMap: boolean[][] = [];
  let hasContent = false;

  for (let y = 0; y < height; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      
      const isContent = !isBackground(r, g, b, a);
      if (isContent) hasContent = true;
      row.push(isContent);
    }
    binaryMap.push(row);
  }

  // If image is blank/solid, return full image or nothing
  if (!hasContent) {
      return [{ xmin: 0, ymin: 0, xmax: 1, ymax: 1, label: 'Full Image' }];
  }

  // 3. Vertical Projection (Scan X columns)
  const xProjection: number[] = new Array(width).fill(0);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      if (binaryMap[y][x]) xProjection[x]++;
    }
  }

  // 4. Find Horizontal Segments (Blobs on X Axis)
  const xSegments: {start: number, end: number}[] = [];
  let inSegment = false;
  let startX = 0;
  // Gap tolerance (pixels) to prevent splitting a character with a gap in the middle
  const GAP_TOLERANCE = 2; 
  let currentGap = 0;
  
  for (let x = 0; x < width; x++) {
    const hasPixel = xProjection[x] > 0;

    if (hasPixel) {
        if (!inSegment) {
            inSegment = true;
            startX = x;
        }
        currentGap = 0; // Reset gap counter
    } else {
        if (inSegment) {
            currentGap++;
            if (currentGap > GAP_TOLERANCE) {
                inSegment = false;
                xSegments.push({ start: startX, end: x - currentGap });
            }
        }
    }
  }
  if (inSegment) xSegments.push({ start: startX, end: width });

  // 5. For each X segment, find Y bounds
  xSegments.forEach(seg => {
    let minY = height;
    let maxY = 0;
    
    // Scan this vertical strip
    for (let x = seg.start; x < seg.end; x++) {
      for (let y = 0; y < height; y++) {
        if (binaryMap[y][x]) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    // Add padding
    const pad = 1;
    minY = Math.max(0, minY - pad);
    maxY = Math.min(height, maxY + pad);
    const segStart = Math.max(0, seg.start - pad);
    const segEnd = Math.min(width, seg.end + pad);

    if (maxY > minY) {
      boxes.push({
        xmin: segStart / width,
        ymin: minY / height,
        xmax: segEnd / width,
        ymax: maxY / height,
        label: 'Sprite'
      });
    }
  });

  return boxes;
};

export const detectObjectsOffline = async (imageSrc: string): Promise<BoundingBox[]> => {
  const img = await loadImage(imageSrc);
  
  // Strategy 1: Attempt Neural Network Detection (COCO-SSD)
  // Only use if window.cocoSsd is actually ready
  let predictions = [];
  const net = await loadModel();
  
  if (net) {
      try {
        predictions = await net.detect(img, 5, 0.4); 
      } catch (e) {
        console.warn("AI Detect Error", e);
      }
  }

  const detectedBoxes: BoundingBox[] = [];

  // Convert TF predictions
  if (predictions.length > 0) {
    predictions.forEach((p: any) => {
      detectedBoxes.push({
        xmin: p.bbox[0] / img.width,
        ymin: p.bbox[1] / img.height,
        xmax: (p.bbox[0] + p.bbox[2]) / img.width,
        ymax: (p.bbox[1] + p.bbox[3]) / img.height,
        label: p.class
      });
    });
  }

  // Strategy 2: If AI found nothing (common for sprites/pixel art), use Projection
  if (detectedBoxes.length === 0) {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const mathBoxes = detectBlobsByProjection(imageData, img.width, img.height);
      detectedBoxes.push(...mathBoxes);
    }
  }

  // Strategy 3: Absolute Fallback
  if (detectedBoxes.length === 0) {
    detectedBoxes.push({
      xmin: 0, ymin: 0, xmax: 1, ymax: 1, label: 'Full Image'
    });
  }

  return detectedBoxes;
};