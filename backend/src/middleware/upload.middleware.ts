import type { NextFunction, Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import { AppError } from '../types/errors.js';
import {
  MAX_IMAGE_FILE_SIZE_BYTES,
  MAX_IMAGES_PER_REQUEST,
} from '../validators/upload.validator.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_FILE_SIZE_BYTES,
    files: MAX_IMAGES_PER_REQUEST,
    fields: 10,
  },
}).array('images', MAX_IMAGES_PER_REQUEST);

function mapMulterError(err: MulterError): AppError {
  switch (err.code) {
    case 'LIMIT_FILE_SIZE':
      return new AppError(413, 'Each uploaded image must be 5 MB or smaller', 'FILE_TOO_LARGE');
    case 'LIMIT_FILE_COUNT':
      return new AppError(
        400,
        `A maximum of ${MAX_IMAGES_PER_REQUEST} images may be uploaded per request`,
        'TOO_MANY_FILES'
      );
    case 'LIMIT_UNEXPECTED_FILE':
      return new AppError(
        400,
        `Images must be uploaded using field "images" (max ${MAX_IMAGES_PER_REQUEST} files)`,
        'INVALID_UPLOAD_FIELD'
      );
    default:
      return new AppError(400, `Upload error: ${err.message}`, 'UPLOAD_VALIDATION_ERROR');
  }
}

/**
 * Parses `multipart/form-data` uploads into memory buffers while enforcing file count and size limits.
 */
export function uploadImagesMiddleware(req: Request, res: Response, next: NextFunction): void {
  upload(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof MulterError) {
      next(mapMulterError(err));
      return;
    }

    if (err instanceof AppError) {
      next(err);
      return;
    }

    next(new AppError(400, 'Invalid multipart upload request', 'INVALID_MULTIPART_REQUEST'));
  });
}
