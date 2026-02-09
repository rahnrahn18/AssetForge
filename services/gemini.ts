import { GoogleGenAI, Type } from "@google/genai";
import { BoundingBox } from "../types";

// Initialize Gemini Client
// Note: API Key must be in process.env.API_KEY
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const analyzeImageForObjects = async (base64Image: string): Promise<BoundingBox[]> => {
  // Remove data URL prefix if present for the API call
  const base64Data = base64Image.split(',')[1] || base64Image;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/png',
              data: base64Data
            }
          },
          {
            text: "Analyze this image. Detect all distinct separate objects, sprites, or characters. Return a pure JSON array of bounding boxes. For each object: ymin, xmin, ymax, xmax (float 0-1) and a short label. If it is a single character, return one box covering it."
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              ymin: { type: Type.NUMBER },
              xmin: { type: Type.NUMBER },
              ymax: { type: Type.NUMBER },
              xmax: { type: Type.NUMBER },
              label: { type: Type.STRING }
            },
            required: ["ymin", "xmin", "ymax", "xmax"]
          }
        }
      }
    });

    if (response.text) {
      // CLEANUP: Remove markdown code blocks if present
      const cleanText = response.text.replace(/```json/g, '').replace(/```/g, '').trim();
      const boxes = JSON.parse(cleanText) as BoundingBox[];
      
      // Fallback: If AI returns empty, force a full box
      if (boxes.length === 0) {
        return [{ ymin: 0, xmin: 0, ymax: 1, xmax: 1, label: "Full Image" }];
      }
      return boxes;
    }
    
    throw new Error("Empty response from AI");

  } catch (error) {
    console.error("Gemini API Error:", error);
    // Do not throw, return empty so the UI handles it gracefully or suggests offline
    return [];
  }
};

export const suggestLayout = async (numImages: number): Promise<{cols: number}> => {
    const sqrt = Math.sqrt(numImages);
    return { cols: Math.ceil(sqrt) };
};