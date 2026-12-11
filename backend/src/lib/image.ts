// Identifies an uploaded image from its bytes (never from the file name or the client's
// Content-Type alone) and reads its dimensions from the header. No image library needed.

export type ImageType = 'jpeg' | 'png' | 'webp';

export interface ImageInfo {
  type: ImageType;
  mime: `image/${ImageType}`;
  ext: 'jpg' | 'png' | 'webp';
  width: number;
  height: number;
}

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_MIN_SIDE = 32;
export const AVATAR_MAX_SIDE = 8000;
export const ALLOWED_AVATAR_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;

const info = (type: ImageType, width: number, height: number): ImageInfo => ({
  type,
  mime: `image/${type}`,
  ext: type === 'jpeg' ? 'jpg' : type,
  width,
  height,
});

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function png(b: Buffer): ImageInfo | null {
  if (b.length < 33 || !PNG_SIGNATURE.every((v, i) => b[i] === v)) return null;
  if (b.toString('latin1', 12, 16) !== 'IHDR') return null;
  return info('png', b.readUInt32BE(16), b.readUInt32BE(20));
}

function jpeg(b: Buffer): ImageInfo | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    if (marker === 0xff) {
      i += 1; // fill byte
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2; // markers without a length
      continue;
    }
    const len = b.readUInt16BE(i + 2);
    if (len < 2) return null;
    // Start-of-frame markers carry the dimensions (C4 = DHT, C8 = JPG, CC = DAC are not frames).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return info('jpeg', b.readUInt16BE(i + 7), b.readUInt16BE(i + 5));
    }
    if (marker === 0xda) return null; // image data before any frame header
    i += 2 + len;
  }
  return null;
}

function webp(b: Buffer): ImageInfo | null {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
  const chunk = b.toString('latin1', 12, 16);
  if (chunk === 'VP8 ') {
    // Lossy: frame tag (3 bytes) then start code 9d 01 2a, then 14-bit width/height.
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return info('webp', b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
  }
  if (chunk === 'VP8L') {
    if (b[20] !== 0x2f) return null;
    const bits = b.readUInt32LE(21);
    return info('webp', (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
  }
  if (chunk === 'VP8X') {
    return info('webp', b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1);
  }
  return null;
}

export type ImageCheck = { ok: true; image: ImageInfo } | { ok: false; reason: string };

/** Validates an avatar upload: real JPEG/PNG/WebP content, matching declared type, sane size and dimensions. */
export function checkAvatarImage(bytes: Buffer, declaredMime?: string): ImageCheck {
  if (bytes.length === 0) return { ok: false, reason: 'The file is empty.' };
  if (bytes.length > AVATAR_MAX_BYTES) return { ok: false, reason: 'The image must be 5 MB or smaller.' };
  const image = png(bytes) ?? jpeg(bytes) ?? webp(bytes);
  if (!image) return { ok: false, reason: 'Upload a JPEG, PNG or WebP image.' };
  if (declaredMime && declaredMime.split(';')[0]!.trim().toLowerCase() !== image.mime) {
    return { ok: false, reason: 'The file content does not match its type.' };
  }
  if (image.width < AVATAR_MIN_SIDE || image.height < AVATAR_MIN_SIDE) {
    return { ok: false, reason: `The image must be at least ${AVATAR_MIN_SIDE}×${AVATAR_MIN_SIDE} pixels.` };
  }
  if (image.width > AVATAR_MAX_SIDE || image.height > AVATAR_MAX_SIDE) {
    return { ok: false, reason: `The image must be at most ${AVATAR_MAX_SIDE} pixels on each side.` };
  }
  return { ok: true, image };
}
