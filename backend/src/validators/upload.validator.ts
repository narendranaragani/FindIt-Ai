import { AppError } from '../types/errors.js';
import type {
  AllowedImageExtension,
  AllowedImageMimeType,
  UploadPurpose,
  ValidatedImageFile,
} from '../types/upload.types.js';

export const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGES_PER_REQUEST = 5;

const VALID_PURPOSES = new Set<UploadPurpose>(['lost-item', 'found-item']);
const RESTRICTED_UPLOAD_FIELDS = [
  'userId',
  'storagePath',
  'path',
  'directory',
  'bucket',
  'filename',
] as const;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

const CANONICAL_STORAGE_PATH_REGEX =
  /^uploads\/([A-Za-z0-9_-]{1,128})\/(lost-item|found-item)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Inspects file magic bytes to verify actual image content (JPEG, PNG, or WebP).
 */
export function detectImageFormat(
  buffer: Buffer
): { mimeType: AllowedImageMimeType; extension: AllowedImageExtension } | null {
  // JPEG: starts with FF D8 FF
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // PNG: starts with 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= PNG_SIGNATURE.length &&
    PNG_SIGNATURE.every((byte, idx) => buffer[idx] === byte)
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  return null;
}

/**
 * Validates the upload purpose and rejects client attempts to override storage paths or userId.
 */
export function validateUploadPurpose(body: unknown): UploadPurpose {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Upload purpose is required', 'INVALID_UPLOAD_PURPOSE');
  }

  const restrictedFields = RESTRICTED_UPLOAD_FIELDS.filter(
    (field) => Object.prototype.hasOwnProperty.call(body, field) && body[field] !== undefined
  );
  if (restrictedFields.length > 0) {
    throw new AppError(
      400,
      `Clients cannot specify restricted upload field(s): ${restrictedFields.join(', ')}`,
      'RESTRICTED_UPLOAD_FIELD'
    );
  }

  if (typeof body.purpose !== 'string' || !VALID_PURPOSES.has(body.purpose as UploadPurpose)) {
    throw new AppError(
      400,
      'Upload purpose must be either "lost-item" or "found-item"',
      'INVALID_UPLOAD_PURPOSE'
    );
  }

  return body.purpose as UploadPurpose;
}

/**
 * Validates uploaded Multer files by size, count, and actual binary magic bytes.
 */
export function validateUploadedFiles(
  files: Express.Multer.File[] | undefined
): ValidatedImageFile[] {
  if (!Array.isArray(files) || files.length === 0) {
    throw new AppError(400, 'At least one image file is required under field "images"', 'NO_FILES_UPLOADED');
  }

  if (files.length > MAX_IMAGES_PER_REQUEST) {
    throw new AppError(
      400,
      `A maximum of ${MAX_IMAGES_PER_REQUEST} images may be uploaded per request`,
      'TOO_MANY_FILES'
    );
  }

  return files.map((file) => {
    if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new AppError(400, 'Uploaded image file cannot be empty', 'EMPTY_IMAGE_FILE');
    }

    if (file.buffer.length > MAX_IMAGE_FILE_SIZE_BYTES) {
      throw new AppError(
        413,
        'Each uploaded image must be 5 MB or smaller',
        'FILE_TOO_LARGE'
      );
    }

    const detected = detectImageFormat(file.buffer);
    if (!detected) {
      throw new AppError(
        400,
        'Invalid file content. Only JPEG, PNG, and WebP images are supported',
        'INVALID_IMAGE_TYPE'
      );
    }

    return {
      buffer: file.buffer,
      mimeType: detected.mimeType,
      extension: detected.extension,
      sizeBytes: file.buffer.length,
    };
  });
}

/**
 * Validates that a client-supplied storagePath matches the strict canonical upload format
 * and extracts its owner UID without allowing arbitrary or traversal paths.
 */
export function parseAndValidateOwnedStoragePath(rawPath: unknown): {
  storagePath: string;
  ownerUid: string;
} {
  if (typeof rawPath !== 'string' || rawPath.trim().length === 0) {
    throw new AppError(400, 'storagePath is required', 'INVALID_STORAGE_PATH');
  }

  const trimmed = rawPath.trim();
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.startsWith('/')) {
    throw new AppError(400, 'Invalid storagePath format', 'INVALID_STORAGE_PATH');
  }

  const match = CANONICAL_STORAGE_PATH_REGEX.exec(trimmed);
  if (!match) {
    throw new AppError(
      400,
      'storagePath must reference a valid managed image upload path',
      'INVALID_STORAGE_PATH'
    );
  }

  return {
    storagePath: trimmed,
    ownerUid: match[1],
  };
}
