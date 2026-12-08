import { randomUUID } from 'node:crypto';
import { getDownloadURL } from 'firebase-admin/storage';
import { storage } from '../config/firebase.js';
import type { AuthenticatedUser } from '../types/auth.types.js';
import { AppError } from '../types/errors.js';
import type {
  UploadedImageInfo,
  UploadPurpose,
  ValidatedImageFile,
} from '../types/upload.types.js';
import { parseAndValidateOwnedStoragePath } from '../validators/upload.validator.js';

type StorageBucket = ReturnType<typeof storage.bucket>;

function isBucketNotConfiguredError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const errObj = error as { code?: unknown; status?: unknown; message?: unknown };
  const message = typeof errObj.message === 'string' ? errObj.message.toLowerCase() : '';

  if (
    message.includes('the specified bucket does not exist') ||
    message.includes('no such bucket') ||
    message.includes('bucket name not specified')
  ) {
    return true;
  }

  return errObj.code === 404 && message.includes('bucket');
}

function mapStorageError(error: unknown, fallbackMessage: string, fallbackCode: string): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (isBucketNotConfiguredError(error)) {
    return new AppError(
      503,
      'Firebase Storage bucket is not configured or does not exist. Enable Storage in Firebase Console or set FIREBASE_STORAGE_BUCKET.',
      'STORAGE_NOT_CONFIGURED'
    );
  }

  return new AppError(500, fallbackMessage, fallbackCode);
}

/**
 * Manages secure image uploads and ownership-verified deletions in Firebase Storage.
 */
export class ImageStorageService {
  private static async cleanupUploadedPaths(bucket: StorageBucket, paths: string[]): Promise<void> {
    if (paths.length === 0) {
      return;
    }

    await Promise.allSettled(
      paths.map((storagePath) => bucket.file(storagePath).delete({ ignoreNotFound: true }))
    );
  }

  /**
   * Uploads validated images under `uploads/<userId>/<purpose>/<uuid>.<ext>`.
   * Cleans up any partially uploaded files if an error occurs mid-batch.
   */
  static async uploadImages(
    userId: string,
    purpose: UploadPurpose,
    files: ValidatedImageFile[]
  ): Promise<UploadedImageInfo[]> {
    const bucket = storage.bucket();
    const uploadedPaths: string[] = [];
    const results: UploadedImageInfo[] = [];

    try {
      for (const file of files) {
        const filename = `${randomUUID()}.${file.extension}`;
        const storagePath = `uploads/${userId}/${purpose}/${filename}`;
        const downloadToken = randomUUID();
        const bucketFile = bucket.file(storagePath);

        await bucketFile.save(file.buffer, {
          resumable: false,
          validation: 'crc32c',
          metadata: {
            contentType: file.mimeType,
            metadata: {
              firebaseStorageDownloadTokens: downloadToken,
              uploadedBy: userId,
              purpose,
            },
          },
        });

        uploadedPaths.push(storagePath);
        const url = await getDownloadURL(bucketFile);

        results.push({
          storagePath,
          url,
          contentType: file.mimeType,
          sizeBytes: file.sizeBytes,
        });
      }

      return results;
    } catch (error) {
      await this.cleanupUploadedPaths(bucket, uploadedPaths);
      throw mapStorageError(error, 'Failed to upload images to storage', 'IMAGE_UPLOAD_FAILED');
    }
  }

  /**
   * Deletes an uploaded image after validating its canonical path and verifying ownership or ADMIN role.
   */
  static async deleteImage(
    rawStoragePath: unknown,
    actor: AuthenticatedUser
  ): Promise<{ storagePath: string }> {
    const { storagePath, ownerUid } = parseAndValidateOwnedStoragePath(rawStoragePath);

    if (ownerUid !== actor.uid && actor.role !== 'ADMIN') {
      throw new AppError(
        403,
        'You do not have permission to delete this image',
        'FORBIDDEN'
      );
    }

    const bucket = storage.bucket();
    const bucketFile = bucket.file(storagePath);

    try {
      const [exists] = await bucketFile.exists();
      if (!exists) {
        throw new AppError(404, 'Image not found in storage', 'IMAGE_NOT_FOUND');
      }

      await bucketFile.delete();
      return { storagePath };
    } catch (error) {
      throw mapStorageError(error, 'Failed to delete image from storage', 'IMAGE_DELETE_FAILED');
    }
  }
}
