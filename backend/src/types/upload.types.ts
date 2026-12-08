export type UploadPurpose = 'lost-item' | 'found-item';

export type AllowedImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export type AllowedImageExtension = 'jpg' | 'png' | 'webp';

export interface ValidatedImageFile {
  buffer: Buffer;
  mimeType: AllowedImageMimeType;
  extension: AllowedImageExtension;
  sizeBytes: number;
}

export interface UploadedImageInfo {
  storagePath: string;
  url: string;
  contentType: AllowedImageMimeType;
  sizeBytes: number;
}
