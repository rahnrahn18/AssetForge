import { BoundingBox, ExportSize, ProcessingOptions } from "../types";

export const loadImage = (src: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
};

const isColorMatch = (r: number, g: number, b: number, tr: number, tg: number, tb: number, tolerance: number) => {
  // Euclidean distance for better color accuracy
  const dist = Math.sqrt(
      Math.pow(r - tr, 2) + 
      Math.pow(g - tg, 2) + 
      Math.pow(b - tb, 2)
  );
  // Normalize distance roughly to 0-255 range equivalent
  return dist <= tolerance * 1.5; 
};

/**
 * PHASE 1: Generate Binary Mask
 * Create a map where 0 = Background, 1 = Foreground/Object
 */
const generateMask = (
    data: Uint8ClampedArray, 
    width: number, 
    height: number, 
    targetColorHex: string, 
    tolerance: number
): Uint8Array => {
    const mask = new Uint8Array(width * height).fill(1); // Default all foreground
    const hex = targetColorHex.replace('#', '');
    const tr = parseInt(hex.substring(0, 2), 16);
    const tg = parseInt(hex.substring(2, 4), 16);
    const tb = parseInt(hex.substring(4, 6), 16);

    // Seed fill (Flood Fill) from corners to identify background
    const stack: [number, number][] = [];
    const visited = new Uint8Array(width * height); // 0 = unvisited
    
    // Seeds: Corners
    const seeds = [[0, 0], [width-1, 0], [0, height-1], [width-1, height-1]];
    
    // Check if corners actually match the target color (or are close enough)
    seeds.forEach(([sx, sy]) => {
        const idx = (sy * width + sx) * 4;
        if (isColorMatch(data[idx], data[idx+1], data[idx+2], tr, tg, tb, tolerance)) {
            stack.push([sx, sy]);
        }
    });

    // Fallback: If corners didn't match the specific target color, rely on global scan
    if (stack.length === 0) {
        for(let i=0; i< width * height; i++) {
            const idx = i * 4;
            if (isColorMatch(data[idx], data[idx+1], data[idx+2], tr, tg, tb, tolerance)) {
                mask[i] = 0; // It matches background color
            }
        }
        return mask;
    }

    // Run Flood Fill for Connectivity (Smart Eraser)
    while (stack.length > 0) {
        const [x, y] = stack.pop()!;
        const i = y * width + x;
        
        if (visited[i]) continue;
        visited[i] = 1;

        const idx = i * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        if (isColorMatch(r, g, b, tr, tg, tb, tolerance)) {
            mask[i] = 0; // Mark as Background

            // Neighbors
            if (x > 0) stack.push([x - 1, y]);
            if (x < width - 1) stack.push([x + 1, y]);
            if (y > 0) stack.push([x, y - 1]);
            if (y < height - 1) stack.push([x, y + 1]);
        }
    }
    
    return mask;
};

const fillInternalHoles = (mask: Uint8Array, width: number, height: number) => {
    // Connectivity check to preserve internal holes (like eyes) vs background
    const visited = new Uint8Array(width * height);
    const stack: number[] = [];

    // 1. Identify "Real Background" (connected to edges)
    for (let x = 0; x < width; x++) {
        if (mask[0 * width + x] === 0) stack.push(0 * width + x);
        if (mask[(height - 1) * width + x] === 0) stack.push((height - 1) * width + x);
    }
    for (let y = 0; y < height; y++) {
        if (mask[y * width + 0] === 0) stack.push(y * width + 0);
        if (mask[y * width + (width - 1)] === 0) stack.push(y * width + (width - 1));
    }

    while (stack.length > 0) {
        const idx = stack.pop()!;
        if (visited[idx]) continue;
        visited[idx] = 1;

        const x = idx % width;
        const y = Math.floor(idx / width);

        const neighbors = [
            { nx: x - 1, ny: y }, { nx: x + 1, ny: y },
            { nx: x, ny: y - 1 }, { nx: x, ny: y + 1 }
        ];

        for (const {nx, ny} of neighbors) {
            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                const nIdx = ny * width + nx;
                if (mask[nIdx] === 0 && !visited[nIdx]) {
                    stack.push(nIdx);
                }
            }
        }
    }

    // 2. Patch Holes (0 but not connected to edge)
    for (let i = 0; i < width * height; i++) {
        if (mask[i] === 0 && visited[i] === 0) {
            mask[i] = 1; // PATCH IT!
        }
    }
};

const applyMaskAndSmooth = (
    data: Uint8ClampedArray, 
    mask: Uint8Array, 
    width: number, 
    height: number
) => {
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const maskVal = mask[y * width + x];

            if (maskVal === 0) {
                data[idx + 3] = 0; // Transparent
            } else {
                // Simple Anti-Aliasing check
                let backgroundNeighbors = 0;
                const neighbors = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
                
                for(const [nx, ny] of neighbors) {
                    if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                        if (mask[ny * width + nx] === 0) backgroundNeighbors++;
                    }
                }

                if (backgroundNeighbors > 0) {
                    data[idx + 3] = 255 - (backgroundNeighbors * 60); 
                } else {
                    data[idx + 3] = 255;
                }
            }
        }
    }
};

export const processCrop = async (
  imageSrc: string,
  box: BoundingBox,
  exportSize: ExportSize,
  options: ProcessingOptions
): Promise<string> => {
  const img = await loadImage(imageSrc);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  if (!ctx) throw new Error("Could not get canvas context");

  const sx = box.xmin * img.width;
  const sy = box.ymin * img.height;
  const sWidth = (box.xmax - box.xmin) * img.width;
  const sHeight = (box.ymax - box.ymin) * img.height;

  let targetWidth = sWidth;
  let targetHeight = sHeight;

  if (exportSize !== ExportSize.ORIGINAL) {
    const size = parseInt(exportSize.split('x')[0]);
    targetWidth = size;
    targetHeight = size;
  }

  canvas.width = targetWidth;
  canvas.height = targetHeight;
  
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, targetWidth, targetHeight);

  // Background Removal Logic
  if (options.removeBackground) {
      const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
      
      let targetHex = options.targetColor;

      // AUTO DETECT: If target color is missing, sample top-left pixel (0,0)
      if (!targetHex) {
          const r = imageData.data[0];
          const g = imageData.data[1];
          const b = imageData.data[2];
          // Convert RGB to Hex
          targetHex = "#" + ("000000" + ((r << 16) | (g << 8) | b).toString(16)).slice(-6);
      }
      
      const mask = generateMask(imageData.data, targetWidth, targetHeight, targetHex, options.tolerance);
      
      fillInternalHoles(mask, targetWidth, targetHeight);

      if (options.smoothEdges) {
         applyMaskAndSmooth(imageData.data, mask, targetWidth, targetHeight);
      } else {
          for(let i=0; i<mask.length; i++) {
              if (mask[i] === 0) imageData.data[i*4 + 3] = 0;
          }
      }

      ctx.putImageData(imageData, 0, 0);
  }

  return canvas.toDataURL("image/png");
};

export const createSpritesheet = async (
  crops: string[], 
  cols: number
): Promise<{ url: string; width: number; height: number }> => {
  if (crops.length === 0) throw new Error("No sprites to pack");

  const images = await Promise.all(crops.map(src => loadImage(src)));
  const padding = 2;
  
  let maxWidth = 0;
  let maxHeight = 0;
  images.forEach(img => {
      if(img.width > maxWidth) maxWidth = img.width;
      if(img.height > maxHeight) maxHeight = img.height;
  });

  const rows = Math.ceil(images.length / cols);
  const sheetWidth = cols * maxWidth + (cols + 1) * padding;
  const sheetHeight = rows * maxHeight + (rows + 1) * padding;

  const canvas = document.createElement("canvas");
  canvas.width = sheetWidth;
  canvas.height = sheetHeight;
  const ctx = canvas.getContext("2d");
  
  if(!ctx) throw new Error("No context");

  images.forEach((img, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = padding + c * (maxWidth + padding) + (maxWidth - img.width) / 2;
    const y = padding + r * (maxHeight + padding) + (maxHeight - img.height) / 2;
    ctx.drawImage(img, x, y);
  });

  return {
    url: canvas.toDataURL("image/png"),
    width: sheetWidth,
    height: sheetHeight
  };
};