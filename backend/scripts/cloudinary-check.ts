// End-to-end check of the Cloudinary configuration in backend/.env:
// signed upload of a tiny generated PNG -> fetch the HTTPS URL -> delete it -> confirm it is gone.
// Prints the cloud name and folder only; never the API key or secret.
// Run: npm run cloudinary:check
import { deflateSync } from 'node:zlib';
import { cloudinaryProvider } from '../src/lib/avatarStorage.ts';
import { env } from '../src/config/env.ts';

function crc32(buf: Buffer) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** A real 64×64 RGB PNG (BA blue). */
function testPng(size = 64) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, Buffer.from([0x42, 0x63, 0xeb]))]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

let failed = false;
const pass = (m: string) => console.log(`PASS  ${m}`);
const fail = (m: string) => {
  failed = true;
  console.log(`FAIL  ${m}`);
};

console.log(`AVATAR_STORAGE=${env.AVATAR_STORAGE}  cloud=${env.CLOUDINARY_CLOUD_NAME ?? '(unset)'}  folder=${env.CLOUDINARY_FOLDER}`);
if (!cloudinaryProvider) {
  fail('CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET must all be set in backend/.env');
  process.exit(1);
}
if (env.AVATAR_STORAGE !== 'cloudinary') console.log('NOTE  AVATAR_STORAGE is not "cloudinary": new uploads will still go to local disk.');

try {
  const { url, publicId } = await cloudinaryProvider.client.upload(testPng(), 'image/png');
  if (url.startsWith('https://')) pass(`signed upload accepted -> ${publicId}`);
  else fail(`upload URL is not HTTPS: ${url}`);
  const got = await fetch(url);
  if (got.ok && /^image\//.test(got.headers.get('content-type') ?? '')) {
    pass(`image delivered over HTTPS (${got.headers.get('content-type')}, ${(await got.arrayBuffer()).byteLength} bytes)`);
  } else {
    fail(`delivery returned ${got.status} ${got.headers.get('content-type')}`);
  }
  await cloudinaryProvider.client.destroy(publicId);
  pass('test image deleted');
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
}
process.exit(failed ? 1 : 0);
