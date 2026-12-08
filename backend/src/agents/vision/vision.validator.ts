import { AppError } from '../../types/errors.js';
import type { VisionAnalysisResult, VisionRequestPurpose } from './vision.types.js';
import { parseAndValidateOwnedStoragePath } from '../../validators/upload.validator.js';

const MAX_UNCLEAR_CONFIDENCE = 0.5;
const ALLOWED_VISION_KEYS = new Set(['imagePath', 'storagePath', 'purpose']);
const VALID_PURPOSES = new Set<VisionRequestPurpose>(['lost', 'found', 'lost-item', 'found-item']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(
      502,
      `AI vision response missing or invalid string field "${fieldName}"`,
      'AI_RESPONSE_INVALID'
    );
  }
  return value.trim();
}

function assertNullableString(value: unknown, fieldName: string): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new AppError(
      502,
      `AI vision response invalid nullable field "${fieldName}"`,
      'AI_RESPONSE_INVALID'
    );
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function assertStringArray(value: unknown, fieldName: string): string[] {
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) {
    throw new AppError(
      502,
      `AI vision response invalid string array field "${fieldName}"`,
      'AI_RESPONSE_INVALID'
    );
  }
  return value.map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}

/**
 * Validates `POST /api/v1/agents/vision/analyze` request body and storage path format.
 */
export function validateAnalyzeVisionRequest(body: unknown): {
  storagePath: string;
  ownerUid: string;
  purpose?: VisionRequestPurpose;
} {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  const extraFields = Object.keys(body).filter(
    (key) => !ALLOWED_VISION_KEYS.has(key) && body[key] !== undefined
  );
  if (extraFields.length > 0) {
    throw new AppError(
      400,
      `Unsupported field(s): ${extraFields.join(', ')}`,
      'INVALID_VISION_REQUEST'
    );
  }

  if (
    body.imagePath !== undefined &&
    body.storagePath !== undefined &&
    body.imagePath !== body.storagePath
  ) {
    throw new AppError(
      400,
      'Conflicting imagePath and storagePath values provided',
      'INVALID_VISION_REQUEST'
    );
  }

  let purpose: VisionRequestPurpose | undefined;
  if (body.purpose !== undefined) {
    if (typeof body.purpose !== 'string' || !VALID_PURPOSES.has(body.purpose as VisionRequestPurpose)) {
      throw new AppError(
        400,
        'purpose must be one of: lost, found, lost-item, found-item',
        'INVALID_VISION_PURPOSE'
      );
    }
    purpose = body.purpose as VisionRequestPurpose;
  }

  const rawPath = body.imagePath ?? body.storagePath;
  const parsed = parseAndValidateOwnedStoragePath(rawPath);

  return {
    ...parsed,
    ...(purpose ? { purpose } : {}),
  };
}

/**
 * Parses and validates Gemini's structured JSON response before returning it to clients.
 */
export function parseAndValidateGeminiVisionResponse(
  rawText: string | undefined
): VisionAnalysisResult {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    throw new AppError(502, 'AI vision service returned an empty response', 'AI_RESPONSE_INVALID');
  }

  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new AppError(502, 'AI vision service returned malformed JSON', 'AI_RESPONSE_MALFORMED');
  }

  if (!isPlainObject(parsed)) {
    throw new AppError(502, 'AI vision response must be a JSON object', 'AI_RESPONSE_INVALID');
  }

  if (typeof parsed.isClear !== 'boolean') {
    throw new AppError(
      502,
      'AI vision response missing boolean field "isClear"',
      'AI_RESPONSE_INVALID'
    );
  }

  if (
    typeof parsed.confidence !== 'number' ||
    !Number.isFinite(parsed.confidence) ||
    parsed.confidence < 0 ||
    parsed.confidence > 1
  ) {
    throw new AppError(
      502,
      'AI vision response field "confidence" must be a number between 0 and 1',
      'AI_RESPONSE_INVALID'
    );
  }

  const isClear = parsed.isClear;
  const confidence = isClear
    ? Math.round(parsed.confidence * 100) / 100
    : Math.min(Math.round(parsed.confidence * 100) / 100, MAX_UNCLEAR_CONFIDENCE);

  const uncertaintyNotes = assertStringArray(parsed.uncertaintyNotes ?? [], 'uncertaintyNotes');
  if (!isClear && uncertaintyNotes.length === 0) {
    uncertaintyNotes.push('Image is unclear or partially obscured; details may be incomplete.');
  }

  return {
    itemName: assertNonEmptyString(parsed.itemName, 'itemName'),
    category: assertNonEmptyString(parsed.category, 'category'),
    brand: assertNullableString(parsed.brand, 'brand'),
    primaryColor: assertNonEmptyString(parsed.primaryColor, 'primaryColor'),
    secondaryColors: assertStringArray(parsed.secondaryColors ?? [], 'secondaryColors'),
    visibleText: assertStringArray(parsed.visibleText, 'visibleText'),
    distinctiveFeatures: assertStringArray(parsed.distinctiveFeatures, 'distinctiveFeatures'),
    physicalCharacteristics: assertStringArray(
      parsed.physicalCharacteristics,
      'physicalCharacteristics'
    ),
    aiDescription: assertNonEmptyString(parsed.aiDescription, 'aiDescription'),
    isClear,
    confidence,
    uncertaintyNotes,
  };
}
