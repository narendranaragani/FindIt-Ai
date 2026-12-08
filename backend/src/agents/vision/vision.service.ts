import { Type } from '@google/genai';
import { env } from '../../config/env.js';
import { storage } from '../../config/firebase.js';
import { getGeminiClient } from '../../config/gemini.js';
import type { AuthenticatedUser } from '../../types/auth.types.js';
import { AppError } from '../../types/errors.js';
import type { AnalyzeVisionResponse } from './vision.types.js';
import {
  detectImageFormat,
  MAX_IMAGE_FILE_SIZE_BYTES,
  parseAndValidateOwnedStoragePath,
} from '../../validators/upload.validator.js';
import { parseAndValidateGeminiVisionResponse } from './vision.validator.js';
import { AgentLogService } from '../shared/agentLog.service.js';

const VISION_PROMPT = `You are the FindIt AI Vision Agent analyzing an image of a lost or found item.
Inspect ONLY what is directly visible in the image.

Rules:
1. Never guess or invent a brand, model, text, or feature that is not clearly visible.
2. If the image is blurry, too dark, heavily cropped, or does not clearly show an identifiable item, set "isClear" to false, keep "confidence" <= 0.4, set unreadable fields (like "brand") to null, and list what is unclear in "uncertaintyNotes".
3. Extract any clearly legible text into "visibleText" (empty array if none).
4. List observable scratches, stickers, engravings, patterns, or wear in "distinctiveFeatures".
5. List material, shape, size cues, or structural traits in "physicalCharacteristics".
6. Write a concise, objective "aiDescription" based strictly on visual evidence without overwriting or assuming user-provided details.`;

const VISION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: [
    'itemName',
    'category',
    'brand',
    'primaryColor',
    'secondaryColors',
    'visibleText',
    'distinctiveFeatures',
    'physicalCharacteristics',
    'aiDescription',
    'isClear',
    'confidence',
    'uncertaintyNotes',
  ],
  properties: {
    itemName: { type: Type.STRING },
    category: { type: Type.STRING },
    brand: { type: Type.STRING, nullable: true },
    primaryColor: { type: Type.STRING },
    secondaryColors: { type: Type.ARRAY, items: { type: Type.STRING } },
    visibleText: { type: Type.ARRAY, items: { type: Type.STRING } },
    distinctiveFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
    physicalCharacteristics: { type: Type.ARRAY, items: { type: Type.STRING } },
    aiDescription: { type: Type.STRING },
    isClear: { type: Type.BOOLEAN },
    confidence: { type: Type.NUMBER },
    uncertaintyNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
};

function isBucketNotConfiguredError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const errObj = error as { code?: unknown; message?: unknown };
  const message = typeof errObj.message === 'string' ? errObj.message.toLowerCase() : '';
  return (
    message.includes('the specified bucket does not exist') ||
    message.includes('no such bucket') ||
    message.includes('bucket name not specified') ||
    (errObj.code === 404 && message.includes('bucket'))
  );
}

function isTimeoutError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const name = (error as { name?: unknown }).name;
  return name === 'TimeoutError' || name === 'AbortError';
}

function isGeminiRateLimitError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const errObj = error as { status?: unknown; code?: unknown; message?: unknown };
  const msg = typeof errObj.message === 'string' ? errObj.message.toLowerCase() : '';
  return errObj.status === 429 || errObj.code === 429 || msg.includes('resource_exhausted');
}

/**
 * Gemini multimodal Vision Agent for analyzing uploaded lost/found item images.
 */
export class VisionAgentService {
  private static async downloadAndValidateImage(storagePath: string): Promise<{
    buffer: Buffer;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  }> {
    const bucket = storage.bucket();
    const bucketFile = bucket.file(storagePath);

    try {
      const [exists] = await bucketFile.exists();
      if (!exists) {
        throw new AppError(404, 'Image not found in storage', 'IMAGE_NOT_FOUND');
      }

      const [metadata] = await bucketFile.getMetadata();
      const declaredSize = Number(metadata.size ?? 0);
      if (Number.isFinite(declaredSize) && declaredSize > MAX_IMAGE_FILE_SIZE_BYTES) {
        throw new AppError(413, 'Stored image exceeds the 5 MB analysis limit', 'FILE_TOO_LARGE');
      }

      const [buffer] = await bucketFile.download();
      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new AppError(400, 'Stored image file is empty', 'EMPTY_IMAGE_FILE');
      }
      if (buffer.length > MAX_IMAGE_FILE_SIZE_BYTES) {
        throw new AppError(413, 'Stored image exceeds the 5 MB analysis limit', 'FILE_TOO_LARGE');
      }

      const detected = detectImageFormat(buffer);
      if (!detected) {
        throw new AppError(
          400,
          'Unsupported image format. Only JPEG, PNG, and WebP images can be analyzed.',
          'INVALID_IMAGE_TYPE'
        );
      }

      return { buffer, mimeType: detected.mimeType };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (isBucketNotConfiguredError(error)) {
        throw new AppError(
          503,
          'Firebase Storage bucket is not configured or does not exist.',
          'STORAGE_NOT_CONFIGURED'
        );
      }
      throw new AppError(500, 'Failed to retrieve image from storage', 'STORAGE_READ_FAILED');
    }
  }

  /**
   * Verifies ownership, validates the stored image, and runs structured Gemini vision analysis.
   */
  static async analyzeImage(
    storagePath: string,
    ownerUid: string,
    actor: Pick<AuthenticatedUser, 'uid' | 'role'>
  ): Promise<AnalyzeVisionResponse> {
    const startMs = Date.now();
    await AgentLogService.record({
      agentType: 'VISION',
      action: 'ANALYZE_IMAGE',
      status: 'STARTED',
      relatedEntityId: storagePath,
    });

    try {
      if (ownerUid !== actor.uid && actor.role !== 'ADMIN') {
        throw new AppError(403, 'You do not have permission to analyze this image', 'FORBIDDEN');
      }

      const { buffer, mimeType } = await this.downloadAndValidateImage(storagePath);
      const geminiClient = getGeminiClient();

      const response = await geminiClient.models.generateContent({
        model: env.geminiVisionModel,
        contents: [
          {
            inlineData: {
              mimeType,
              data: buffer.toString('base64'),
            },
          },
          VISION_PROMPT,
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: VISION_RESPONSE_SCHEMA,
          temperature: 0.1,
          abortSignal: AbortSignal.timeout(env.geminiRequestTimeoutMs),
        },
      });

      const analysis = parseAndValidateGeminiVisionResponse(response.text);

      await AgentLogService.record({
        agentType: 'VISION',
        action: 'ANALYZE_IMAGE',
        status: 'COMPLETED',
        relatedEntityId: storagePath,
        durationMs: Date.now() - startMs,
      });

      return {
        storagePath,
        model: env.geminiVisionModel,
        ...analysis,
      };
    } catch (error) {
      let mappedError: AppError;
      if (error instanceof AppError) {
        mappedError = error;
      } else if (isTimeoutError(error)) {
        mappedError = new AppError(504, 'AI vision analysis request timed out', 'AI_REQUEST_TIMEOUT');
      } else if (isGeminiRateLimitError(error)) {
        mappedError = new AppError(
          429,
          'AI vision rate limit exceeded. Please try again shortly.',
          'AI_RATE_LIMITED'
        );
      } else {
        console.error(
          '[VisionAgentService] Gemini API error:',
          error instanceof Error ? error.message : 'Unknown error'
        );
        mappedError = new AppError(502, 'AI vision analysis failed', 'AI_SERVICE_ERROR');
      }

      await AgentLogService.record({
        agentType: 'VISION',
        action: 'ANALYZE_IMAGE',
        status: 'FAILED',
        relatedEntityId: storagePath,
        durationMs: Date.now() - startMs,
        errorCode: mappedError.code,
      });

      throw mappedError;
    }
  }

  /**
   * Best-effort analysis used during report creation. Never throws: AI or storage problems
   * must not make report creation fail. Returns null when analysis is unavailable.
   */
  static async analyzeSafely(
    storagePath: string,
    userId: string
  ): Promise<AnalyzeVisionResponse | null> {
    try {
      const { ownerUid } = parseAndValidateOwnedStoragePath(storagePath);
      return await this.analyzeImage(storagePath, ownerUid, { uid: userId, role: 'USER' });
    } catch (error) {
      console.error(
        '[VisionAgentService] Best-effort analysis skipped:',
        error instanceof AppError ? error.code : 'UNKNOWN'
      );
      return null;
    }
  }
}
