// Prepares a profile photo in the browser before upload: checks type and size, crops to a centred
// square, scales to at most 512 px and re-encodes (WebP, or JPEG where WebP encoding is unavailable).
// Re-encoding also drops embedded metadata such as GPS location. The server validates again.

export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const OUTPUT_SIDE = 512;

export interface PreparedAvatar {
  blob: Blob;
  type: string;
  previewUrl: string;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function prepareAvatar(file: File): Promise<PreparedAvatar> {
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP image.');
  if (file.size > AVATAR_MAX_BYTES) throw new Error('The image must be 5 MB or smaller.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This file could not be read as an image.');
  }
  const side = Math.min(bitmap.width, bitmap.height);
  if (side < 32) {
    bitmap.close();
    throw new Error('The image must be at least 32 × 32 pixels.');
  }
  const size = Math.min(OUTPUT_SIDE, side);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not process this image.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();

  let blob = await toBlob(canvas, 'image/webp', 0.86);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.88);
  if (!blob) throw new Error('Your browser could not process this image.');
  return { blob, type: blob.type, previewUrl: URL.createObjectURL(blob) };
}
