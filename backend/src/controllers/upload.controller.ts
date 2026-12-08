import type { NextFunction, Request, Response } from 'express';
import { ImageStorageService } from '../services/imageStorage.service.js';
import { AppError } from '../types/errors.js';
import {
  validateUploadedFiles,
  validateUploadPurpose,
} from '../validators/upload.validator.js';

/**
 * HTTP handlers for authenticated image upload and deletion endpoints.
 */
export class UploadController {
  /**
   * POST /api/v1/uploads/images
   */
  static async uploadImages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const purpose = validateUploadPurpose(req.body);
      const validatedFiles = validateUploadedFiles(req.files as Express.Multer.File[] | undefined);
      const images = await ImageStorageService.uploadImages(req.user.uid, purpose, validatedFiles);

      res.status(201).json({
        success: true,
        message: 'Images uploaded successfully',
        data: { images },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/uploads/images
   */
  static async deleteImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const rawBody = req.body as { storagePath?: unknown } | undefined;
      const storagePath = rawBody?.storagePath ?? req.query?.storagePath;
      const result = await ImageStorageService.deleteImage(storagePath, req.user);

      res.status(200).json({
        success: true,
        message: 'Image deleted successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
