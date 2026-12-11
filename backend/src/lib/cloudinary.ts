// Minimal Cloudinary client for profile photos: signed upload and destroy over HTTPS.
// No SDK and no unsigned presets. The API secret is only used to compute signatures; it is never
// sent, logged or returned. Pure module (node:crypto + fetch) so it can be unit-tested offline.
import { createHash, randomUUID } from 'node:crypto';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
  /** Request timeout in ms (default 20 s). */
  timeoutMs?: number;
  /** Injected for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
}

/** Raised for any Cloudinary failure. `message` is safe to log; it never contains credentials. */
export class CloudinaryError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'CloudinaryError';
    this.status = status;
  }
}

/** Cloudinary signature: params sorted by key, joined as k=v with "&", secret appended, SHA-1 hex. */
export function cloudinarySignature(params: Record<string, string>, apiSecret: string): string {
  const base = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(base + apiSecret).digest('hex');
}

/** Profile photos: square crop centred on a face if one is found, 512 px, stored as WebP. */
export const AVATAR_TRANSFORMATION = 'c_fill,g_face,w_512,h_512,q_auto:good';

export class CloudinaryClient {
  private readonly cfg: Required<Omit<CloudinaryConfig, 'fetchImpl'>> & { fetchImpl: typeof fetch };

  constructor(cfg: CloudinaryConfig) {
    if (!/^[a-z0-9_-]+$/i.test(cfg.cloudName)) throw new CloudinaryError('Invalid Cloudinary cloud name.');
    if (!cfg.apiKey || !cfg.apiSecret) throw new CloudinaryError('Cloudinary API key and secret are required.');
    this.cfg = { timeoutMs: 20_000, ...cfg, folder: cfg.folder.replace(/^\/+|\/+$/g, ''), fetchImpl: cfg.fetchImpl ?? fetch };
  }

  get folder() {
    return this.cfg.folder;
  }

  /** True only for public IDs inside our avatar folder (ids always come from our database, never from users). */
  ownsPublicId(publicId: string): boolean {
    return publicId.startsWith(`${this.cfg.folder}/`) && !publicId.includes('..');
  }

  private async post(action: 'upload' | 'destroy', params: Record<string, string>, file?: string) {
    const form = new FormData();
    for (const [k, v] of Object.entries(params)) form.append(k, v);
    form.append('api_key', this.cfg.apiKey);
    form.append('signature', cloudinarySignature(params, this.cfg.apiSecret));
    if (file) form.append('file', file);
    let res: Response;
    try {
      res = await this.cfg.fetchImpl(`https://api.cloudinary.com/v1_1/${this.cfg.cloudName}/image/${action}`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
      });
    } catch (err) {
      const timedOut = (err as Error)?.name === 'TimeoutError';
      throw new CloudinaryError(timedOut ? `Cloudinary ${action} timed out` : `Cloudinary ${action} could not be reached`);
    }
    const json = (await res.json().catch(() => ({}))) as {
      secure_url?: string;
      public_id?: string;
      result?: string;
      error?: { message?: string };
    };
    if (!res.ok) {
      // Cloudinary's error text describes the problem (e.g. "Invalid Signature"); it does not echo the secret.
      throw new CloudinaryError(`Cloudinary ${action} failed (${res.status}): ${json.error?.message ?? 'unknown error'}`, res.status);
    }
    return json;
  }

  /** Uploads image bytes; returns the HTTPS URL and the public ID to store. */
  async upload(bytes: Buffer, mime: string): Promise<{ url: string; publicId: string }> {
    const params = {
      folder: this.cfg.folder,
      public_id: randomUUID(),
      timestamp: String(Math.floor(Date.now() / 1000)),
      transformation: AVATAR_TRANSFORMATION,
      format: 'webp',
      overwrite: 'false',
    };
    const out = await this.post('upload', params, `data:${mime};base64,${bytes.toString('base64')}`);
    if (!out.secure_url?.startsWith('https://') || !out.public_id) throw new CloudinaryError('Cloudinary upload returned no HTTPS URL');
    return { url: out.secure_url, publicId: out.public_id };
  }

  /** Deletes an image in our folder. "not found" counts as success (already gone). */
  async destroy(publicId: string): Promise<void> {
    if (!this.ownsPublicId(publicId)) return;
    const out = await this.post('destroy', { public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)), invalidate: 'true' });
    if (out.result && out.result !== 'ok' && out.result !== 'not found') {
      throw new CloudinaryError(`Cloudinary destroy returned "${out.result}"`);
    }
  }
}
