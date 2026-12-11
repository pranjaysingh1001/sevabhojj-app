import { GoogleGenAI, Type } from '@google/genai';
import type { QualityScreeningResult } from '../database/schema';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface VisionScreenInput {
  base64Image: string;
  mimeType: string;
  foodTitle: string;
  foodCategory: string;
}

export interface RawVisionEstimate {
  status?: string;
  confidence?: number;
  quality_score?: number;
  estimated_shelf_life_hours?: number;
  storage_guidance?: string;
  recommendation?: string;
}

/**
 * Returns conservative baseline safe consumption windows (hours) by food category
 * when visual screening degrades or a model omits an explicit shelf-life value.
 */
export function getCategoryDefaultShelfLifeHours(foodCategory: string): number {
  switch (foodCategory) {
    case 'Cooked Meals':
      return 4;
    case 'Bakery':
      return 18;
    case 'Raw Produce':
      return 24;
    case 'Packaged Goods':
      return 48;
    default:
      return 6;
  }
}

export function getCategoryDefaultStorageGuidance(foodCategory: string): string {
  switch (foodCategory) {
    case 'Cooked Meals':
      return 'Keep tightly covered above 60°C for immediate dispatch, or chill below 5°C within 1 hour.';
    case 'Bakery':
      return 'Store sealed in a cool, dry crate away from heat and moisture.';
    case 'Raw Produce':
      return 'Keep ventilated in clean crates out of direct sunlight; refrigerate leafy greens.';
    case 'Packaged Goods':
      return 'Verify intact factory seals and store in a dry shaded area until pickup.';
    default:
      return 'Keep sealed in food-grade containers and transfer promptly to recipient storage.';
  }
}

/**
 * Pure normalization & safety-gate enforcement for Gemini Vision quality + shelf-life estimates.
 */
export function normalizeVisionEstimate(
  raw: RawVisionEstimate,
  foodCategory: string,
  usedModel: string
): QualityScreeningResult {
  const rawStatus = raw.status ?? 'Flagged for Review';
  const normalizedStatus: QualityScreeningResult['status'] =
    rawStatus === 'Fresh' || rawStatus === 'Spoiled' || rawStatus === 'Flagged for Review'
      ? rawStatus
      : 'Flagged for Review';

  const confidence = Number(
    Math.min(0.99, Math.max(0.1, Number.isFinite(Number(raw.confidence)) ? Number(raw.confidence) : 0.85)).toFixed(2)
  );
  const safetyApproved = normalizedStatus === 'Fresh' && confidence >= 0.7;

  const finalStatus: QualityScreeningResult['status'] = safetyApproved
    ? 'Fresh'
    : normalizedStatus === 'Spoiled'
      ? 'Spoiled'
      : 'Flagged for Review';

  const rawQuality = Number(raw.quality_score);
  const fallbackQuality =
    finalStatus === 'Fresh'
      ? Math.round(confidence * 100)
      : finalStatus === 'Spoiled'
        ? 15
        : 55;
  const qualityScore = Math.round(
    Math.min(100, Math.max(0, Number.isFinite(rawQuality) ? rawQuality : fallbackQuality))
  );

  let estimatedShelfLifeHours: number;
  if (finalStatus === 'Spoiled') {
    estimatedShelfLifeHours = 0;
  } else {
    const rawHours = Number(raw.estimated_shelf_life_hours);
    const baseHours =
      Number.isFinite(rawHours) && rawHours > 0
        ? rawHours
        : getCategoryDefaultShelfLifeHours(foodCategory);
    const clamped = Math.min(72, Math.max(0.5, baseHours));
    estimatedShelfLifeHours = Math.round(clamped * 2) / 2;
  }

  return {
    model: `FoodSafety-Vision (${usedModel})`,
    status: finalStatus,
    confidence,
    safety_approved: safetyApproved,
    estimated_shelf_life_hours: estimatedShelfLifeHours,
    quality_score: qualityScore,
    storage_guidance:
      typeof raw.storage_guidance === 'string' && raw.storage_guidance.trim()
        ? raw.storage_guidance.trim()
        : getCategoryDefaultStorageGuidance(foodCategory),
    recommendation:
      typeof raw.recommendation === 'string' && raw.recommendation.trim()
        ? raw.recommendation.trim()
        : safetyApproved
          ? 'Visual freshness and packaging integrity passed preliminary screening.'
          : 'Confidence below threshold or packaging requires coordinator review.',
    source: 'gemini-vision',
  };
}

/**
 * AI Computer Vision Microservice Layer (Module B from foodrescue.pdf).
 * Inspects uploaded food photos for visual freshness, absence of spoilage,
 * container packaging integrity, quality score, and estimated safe shelf life.
 * Enforces the >= 0.70 confidence safety gate.
 */
export async function screenFoodImageQuality(
  input: VisionScreenInput
): Promise<{ ok: true; result: QualityScreeningResult } | { ok: false; error: string; result: QualityScreeningResult }> {
  const defaultHours = getCategoryDefaultShelfLifeHours(input.foodCategory);
  const defaultGuidance = getCategoryDefaultStorageGuidance(input.foodCategory);

  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      error: 'AI visual screening service key is not configured on this server.',
      result: {
        model: 'Vision-Service-Offline',
        status: 'Manual Verification Required',
        confidence: 0,
        safety_approved: false,
        estimated_shelf_life_hours: defaultHours,
        quality_score: null,
        storage_guidance: defaultGuidance,
        recommendation:
          'Automated vision screening is offline. Using category baseline shelf life; confirm food freshness and container seal manually below to continue.',
        source: 'fallback',
      },
    };
  }

  const visionPrompt =
    `Inspect this surplus food donation photo for "${input.foodTitle}" (category: ${input.foodCategory}). ` +
    `Evaluate visual freshness, cleanliness, absence of mold or visible spoilage, and container/packaging integrity. ` +
    `Estimate the remaining safe consumption shelf life in hours based on the visible food type and packaging (use 0 if spoiled; typical values: 2-6 hours for hot cooked meals, 12-24 hours for sealed bakery, 18-48 hours for intact produce/packaged goods). ` +
    `Return JSON with: status ("Fresh", "Flagged for Review", or "Spoiled"), confidence (0.0 to 1.0), quality_score (0 to 100), estimated_shelf_life_hours (number), storage_guidance (brief 1-sentence handling tip), and recommendation (concise 1-sentence assessment for the food rescue coordinator).`;

  const candidateModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  let responseText: string | undefined;
  let usedModel = 'gemini-4-hydrogen';
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < candidateModels.length; attempt++) {
    const modelName = candidateModels[attempt];
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.base64Image,
              },
            },
            { text: visionPrompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              status: {
                type: Type.STRING,
                description: 'One of Fresh, Flagged for Review, or Spoiled',
              },
              confidence: {
                type: Type.NUMBER,
                description: 'Confidence score between 0 and 1',
              },
              quality_score: {
                type: Type.NUMBER,
                description: 'Overall visual food freshness and hygiene score from 0 to 100',
              },
              estimated_shelf_life_hours: {
                type: Type.NUMBER,
                description: 'Estimated safe remaining shelf life in hours (0 if Spoiled)',
              },
              storage_guidance: {
                type: Type.STRING,
                description: 'Brief 1-sentence temperature or storage handling instruction',
              },
              recommendation: {
                type: Type.STRING,
                description: 'Brief 1-sentence visual food safety assessment',
              },
            },
            required: [
              'status',
              'confidence',
              'quality_score',
              'estimated_shelf_life_hours',
              'storage_guidance',
              'recommendation',
            ],
          },
        },
      });
      responseText = response.text;
      usedModel = modelName;
      break;
    } catch (attemptErr) {
      lastErr = attemptErr;
      if (attempt < candidateModels.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
  }

  if (!responseText) {
    let friendlyReason = 'Automated visual screening is temporarily experiencing high demand.';
    if (lastErr instanceof Error) {
      try {
        const parsedErr = JSON.parse(lastErr.message);
        if (typeof parsedErr?.error?.message === 'string') {
          friendlyReason = parsedErr.error.message;
        }
      } catch {
        if (!lastErr.message.startsWith('{')) {
          friendlyReason = lastErr.message;
        }
      }
    }
    return {
      ok: false,
      error: friendlyReason,
      result: {
        model: 'Vision-Service-Degraded',
        status: 'Manual Verification Required',
        confidence: 0,
        safety_approved: false,
        estimated_shelf_life_hours: defaultHours,
        quality_score: null,
        storage_guidance: defaultGuidance,
        recommendation:
          'Automated vision screening is temporarily unavailable. A conservative category shelf-life baseline is provided—confirm container hygiene manually below to proceed.',
        source: 'fallback',
      },
    };
  }

  const parsed = JSON.parse(responseText.trim()) as RawVisionEstimate;
  return {
    ok: true,
    result: normalizeVisionEstimate(parsed, input.foodCategory, usedModel),
  };
}
