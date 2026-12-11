// Where profile photos live.
//   AVATAR_STORAGE=local       files under UPLOAD_DIR/avatars (development only)
//   AVATAR_STORAGE=cloudinary  Cloudinary signed uploads (production; Render's disk is wiped on deploy)
// New uploads always go to the configured provider; there is no silent fallback to local disk.
// Old photos are deleted by whichever provider holds them (worked out from the stored key), so
// switching providers does not leave earlier photos behind. Credentials stay on the server.
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.ts';
import { CloudinaryClient, CloudinaryError } from './cloudinary.ts';
import { AppError } from './errors.ts';
import type { ImageInfo } from './image.ts';
import { logger } from './logger.ts';

export interface StoredAvatar {
  url: string;
  key: string;
}

export interface AvatarStorage {
  readonly name: 'local' | 'cloudinary';
  save(bytes: Buffer, image: ImageInfo): Promise<StoredAvatar>;
  remove(key: string): Promise<void>;
}

/** URL prefix under which local avatars are served (inside /api so the Vite dev proxy forwards it). */
export const LOCAL_AVATAR_ROUTE = '/api/uploads/avatars';
export const localAvatarDir = () => path.resolve(env.UPLOAD_DIR, 'avatars');
export const LOCAL_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export class LocalAvatarStorage implements AvatarStorage {
  readonly name = 'local' as const;

  async save(bytes: Buffer, image: ImageInfo): Promise<StoredAvatar> {
    const dir = localAvatarDir();
    await mkdir(dir, { recursive: true });
    // Server-generated name: random UUID plus the extension of the *detected* type.
    const key = `${randomUUID()}.${image.ext}`;
    await writeFile(path.join(dir, key), bytes, { flag: 'wx', mode: 0o644 });
    return { key, url: `${LOCAL_AVATAR_ROUTE}/${key}` };
  }

  async remove(key: string): Promise<void> {
    if (!LOCAL_KEY.test(key)) return; // only names this class generated; blocks path traversal
    await unlink(path.join(localAvatarDir(), key)).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
  }
}

export class CloudinaryAvatarStorage implements AvatarStorage {
  readonly name = 'cloudinary' as const;
  readonly client: CloudinaryClient;
  constructor(client: CloudinaryClient) {
    this.client = client;
  }

  async save(bytes: Buffer, image: ImageInfo): Promise<StoredAvatar> {
    const { url, publicId } = await this.client.upload(bytes, image.mime);
    return { url, key: publicId };
  }

  remove(key: string): Promise<void> {
    return this.client.destroy(key);
  }
}

export const localStorageProvider = new LocalAvatarStorage();

/** Cloudinary provider when credentials are configured (also used to clean up after a switch back to local). */
export const cloudinaryProvider: CloudinaryAvatarStorage | null =
  env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
    ? new CloudinaryAvatarStorage(
        new CloudinaryClient({
          cloudName: env.CLOUDINARY_CLOUD_NAME,
          apiKey: env.CLOUDINARY_API_KEY,
          apiSecret: env.CLOUDINARY_API_SECRET,
          folder: env.CLOUDINARY_FOLDER,
        }),
      )
    : null;

/** Provider for new uploads. env validation guarantees credentials exist when cloudinary is selected. */
export const avatarStorage: AvatarStorage = env.AVATAR_STORAGE === 'cloudinary' ? cloudinaryProvider! : localStorageProvider;

/** Stores a validated image with the configured provider. Storage failures become a 502 without details. */
export async function storeAvatar(bytes: Buffer, image: ImageInfo): Promise<StoredAvatar> {
  try {
    return await avatarStorage.save(bytes, image);
  } catch (err) {
    logger.warn({ provider: avatarStorage.name, reason: err instanceof Error ? err.message : 'unknown' }, 'Profile photo upload to storage failed');
    throw new AppError(502, 'STORAGE_UNAVAILABLE', 'Your photo could not be stored right now. Your current photo is unchanged. Please try again.');
  }
}

/**
 * Deletes a previously stored photo with the provider that holds it. Keys only ever come from our
 * database (never from a request). Failures are logged, not thrown: the profile change already succeeded.
 */
export async function removeStoredAvatar(key: string, userId: string): Promise<void> {
  try {
    if (LOCAL_KEY.test(key)) return await localStorageProvider.remove(key);
    if (cloudinaryProvider?.client.ownsPublicId(key)) return await cloudinaryProvider.remove(key);
    logger.warn({ userId, key }, 'Previous profile photo belongs to no configured provider; not deleted');
  } catch (err) {
    const reason = err instanceof CloudinaryError || err instanceof Error ? err.message : 'unknown';
    logger.warn({ userId, key, reason }, 'Could not delete previous profile photo (orphan left in storage)');
  }
}

if (env.AVATAR_STORAGE === 'local' && env.NODE_ENV === 'production') {
  logger.warn('AVATAR_STORAGE=local in production: profile photos are lost when the server filesystem is reset. Use cloudinary.');
}
