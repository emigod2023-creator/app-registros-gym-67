import type { PhotoRecord } from '../types/gym';
import { createId } from './validation';

const MAX_DIMENSION = 1080;
const JPEG_QUALITY = 0.82;

export async function compressImageFileToPhotoRecord(
  file: File,
  existingPhotoId?: string
): Promise<PhotoRecord> {
  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo cargar la imagen seleccionada.'));
      el.src = imageUrl;
    });

    let targetWidth = img.naturalWidth || img.width;
    let targetHeight = img.naturalHeight || img.height;

    if (targetWidth > MAX_DIMENSION || targetHeight > MAX_DIMENSION) {
      const ratio = Math.min(MAX_DIMENSION / targetWidth, MAX_DIMENSION / targetHeight);
      targetWidth = Math.max(1, Math.round(targetWidth * ratio));
      targetHeight = Math.max(1, Math.round(targetHeight * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el procesador de imagen.');
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error('Error al comprimir la fotografía.'));
          }
        },
        'image/jpeg',
        JPEG_QUALITY
      );
    });

    return {
      id: existingPhotoId || createId('photo'),
      blob,
      mimeType: blob.type || 'image/jpeg',
      width: targetWidth,
      height: targetHeight,
      sizeBytes: blob.size,
      updatedAt: Date.now(),
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
