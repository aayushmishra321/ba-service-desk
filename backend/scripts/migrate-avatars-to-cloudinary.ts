// Moves profile photos stored on local disk to Cloudinary.
//   npm run avatars:migrate -- --dry-run       show what would happen, change nothing
//   npm run avatars:migrate                    migrate; local files are KEPT
//   npm run avatars:migrate -- --delete-local  also delete each local file after its migration is verified
// Safe to re-run: users already on Cloudinary are skipped. For each user it uploads, checks the new
// URL serves an image, and only then switches the database row, and only if the row still points at the
// same local photo. Any failure leaves that user's existing photo untouched.
import { readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { LOCAL_KEY, cloudinaryProvider, localAvatarDir } from '../src/lib/avatarStorage.ts';
import { checkAvatarImage } from '../src/lib/image.ts';
import { prisma } from '../src/lib/prisma.ts';

const dryRun = process.argv.includes('--dry-run');
const deleteLocal = process.argv.includes('--delete-local');

if (!cloudinaryProvider) {
  console.error('Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in backend/.env first.');
  process.exit(1);
}
const cloud = cloudinaryProvider.client;

const users = (await prisma.user.findMany({ where: { avatarStorageKey: { not: null } }, select: { id: true, email: true, avatarStorageKey: true } })).filter((u) =>
  LOCAL_KEY.test(u.avatarStorageKey ?? ''),
);
console.log(`${users.length} user(s) with a locally stored photo${dryRun ? ' (dry run)' : ''}.`);

let migrated = 0;
let failed = 0;
for (const u of users) {
  const key = u.avatarStorageKey!;
  const file = path.join(localAvatarDir(), key);
  const tag = `${u.email} (${key})`;
  try {
    const bytes = await readFile(file).catch(() => null);
    if (!bytes) throw new Error(`local file missing at ${file}`);
    const check = checkAvatarImage(bytes);
    if (!check.ok) throw new Error(`local file is not a valid photo: ${check.reason}`);
    if (dryRun) {
      console.log(`WOULD MIGRATE  ${tag}`);
      continue;
    }
    const { url, publicId } = await cloud.upload(bytes, check.image.mime);
    const probe = await fetch(url, { method: 'HEAD' });
    if (!probe.ok || !/^image\//.test(probe.headers.get('content-type') ?? '')) {
      await cloud.destroy(publicId).catch(() => undefined);
      throw new Error(`uploaded image did not verify (HTTP ${probe.status})`);
    }
    // Switch only if the user still has the same local photo (they may have changed it meanwhile).
    const { count } = await prisma.user.updateMany({ where: { id: u.id, avatarStorageKey: key }, data: { avatarUrl: url, avatarStorageKey: publicId } });
    if (count !== 1) {
      await cloud.destroy(publicId).catch(() => undefined);
      throw new Error('photo changed during migration; skipped (will be picked up next run if still local)');
    }
    if (deleteLocal) await unlink(file).catch(() => console.warn(`  could not delete ${file}; remove it manually`));
    migrated++;
    console.log(`MIGRATED       ${tag} -> ${publicId}${deleteLocal ? ' (local file deleted)' : ' (local file kept)'}`);
  } catch (err) {
    failed++;
    console.log(`FAILED         ${tag}: ${err instanceof Error ? err.message : String(err)} (existing photo unchanged)`);
  }
}
console.log(`Done: ${migrated} migrated, ${failed} failed, ${users.length - migrated - failed} not attempted.`);
await prisma.$disconnect();
process.exit(failed ? 1 : 0);
