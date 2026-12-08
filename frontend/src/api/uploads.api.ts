import { request } from './client';
import type { UploadedImage } from '../types/api';

export const uploadsApi = {
  /** Uploads one image (multipart field "images"). Reports byte progress. */
  uploadImage: async (
    file: File,
    purpose: 'lost-item' | 'found-item',
    onProgress?: (percent: number) => void
  ): Promise<UploadedImage> => {
    const form = new FormData();
    form.append('purpose', purpose); // text fields must precede files for multer
    form.append('images', file);
    const data = await request<{ images: UploadedImage[] }>({
      method: 'POST',
      url: '/uploads/images',
      data: form,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    });
    const image = data.images[0];
    if (!image) throw new Error('The server did not return an uploaded image.');
    return image;
  },
  deleteImage: (storagePath: string) =>
    request<unknown>({ method: 'DELETE', url: '/uploads/images', data: { storagePath } }),
};
