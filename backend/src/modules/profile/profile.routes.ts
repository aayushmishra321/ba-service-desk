// My Profile: every signed-in user reads and edits *their own* record. The user is always taken
// from the verified token (req.user), never from the URL or body, and only allowlisted fields change.
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { logActivity } from '../../lib/activity.ts';
import { avatarStorage, removeStoredAvatar, storeAvatar } from '../../lib/avatarStorage.ts';
import { AppError, notFound } from '../../lib/errors.ts';
import { ok, parse } from '../../lib/http.ts';
import { ALLOWED_AVATAR_MIME, AVATAR_MAX_BYTES, checkAvatarImage } from '../../lib/image.ts';
import { signToken } from '../../lib/jwt.ts';
import { logger } from '../../lib/logger.ts';
import { hashPassword, verifyPassword } from '../../lib/password.ts';
import { prisma } from '../../lib/prisma.ts';
import { currentUser } from '../../middleware/auth.ts';
import { ChangePasswordSchema, ProfileUpdateSchema } from './profile.schemas.ts';
import { workOverview } from './profile.service.ts';

export const profileRouter = Router();

/** Never includes passwordHash or avatarStorageKey. */
const profileSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  availability: true,
  isActive: true,
  createdAt: true,
  phone: true,
  bio: true,
  avatarUrl: true,
  passwordChangedAt: true,
} as const;

async function loadProfile(userId: string) {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: profileSelect });
  if (!me) throw notFound('User');
  return me;
}

profileRouter.get('/users/me', async (req, res) => {
  ok(res, await loadProfile(currentUser(req).id));
});

profileRouter.patch('/users/me', async (req, res) => {
  const body = parse(ProfileUpdateSchema, req.body);
  const me = currentUser(req);
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({ where: { id: me.id }, data: { name: body.name, phone: body.phone, bio: body.bio }, select: profileSelect });
    await logActivity(tx, { actorId: me.id, entityType: 'user', entityId: me.id, action: 'PROFILE_UPDATED', details: { fields: Object.keys(body).join(',') } });
    return u;
  });
  ok(res, updated);
});

profileRouter.get('/users/me/overview', async (req, res) => {
  const me = currentUser(req);
  ok(res, await workOverview(me.id, me.role));
});

const avatarLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `avatar:${req.user?.id ?? 'anon'}`,
  handler: (_req, res) =>
    res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many photo changes. Try again in 15 minutes.' } }),
});

// Raw image body (Content-Type image/jpeg|png|webp), at most 5 MB. Anything else never reaches the handler body.
const rawImage = express.raw({ type: [...ALLOWED_AVATAR_MIME], limit: AVATAR_MAX_BYTES });

profileRouter.put('/users/me/avatar', avatarLimiter, rawImage, async (req, res) => {
  const me = currentUser(req);
  if (!Buffer.isBuffer(req.body)) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Upload a JPEG, PNG or WebP image.');
  }
  const check = checkAvatarImage(req.body, req.headers['content-type']);
  if (!check.ok) throw new AppError(422, 'INVALID_IMAGE', check.reason);

  // 1. Upload the new photo first. If this fails, nothing in the database changes.
  const stored = await storeAvatar(req.body, check.image);
  let previousKey: string | null = null;
  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const before = await tx.user.findUnique({ where: { id: me.id }, select: { avatarStorageKey: true } });
      previousKey = before?.avatarStorageKey ?? null;
      const u = await tx.user.update({ where: { id: me.id }, data: { avatarUrl: stored.url, avatarStorageKey: stored.key }, select: profileSelect });
      await logActivity(tx, { actorId: me.id, entityType: 'user', entityId: me.id, action: 'AVATAR_UPDATED' });
      return u;
    });
  } catch (err) {
    // 2a. Database update failed: delete the just-uploaded photo; the old one stays in place.
    await avatarStorage.remove(stored.key).catch((e: unknown) => logger.warn({ userId: me.id, reason: (e as Error)?.message }, 'Could not clean up new photo after failed update'));
    throw err;
  }
  // 3. Only after the database points at the new photo, delete the previous one (from whichever provider holds it).
  if (previousKey) await removeStoredAvatar(previousKey, me.id);
  ok(res, updated);
});

profileRouter.delete('/users/me/avatar', avatarLimiter, async (req, res) => {
  const me = currentUser(req);
  let previousKey: string | null = null;
  const updated = await prisma.$transaction(async (tx) => {
    const before = await tx.user.findUnique({ where: { id: me.id }, select: { avatarStorageKey: true } });
    previousKey = before?.avatarStorageKey ?? null;
    const u = await tx.user.update({ where: { id: me.id }, data: { avatarUrl: null, avatarStorageKey: null }, select: profileSelect });
    if (previousKey) await logActivity(tx, { actorId: me.id, entityType: 'user', entityId: me.id, action: 'AVATAR_REMOVED' });
    return u;
  });
  if (previousKey) await removeStoredAvatar(previousKey, me.id);
  ok(res, updated);
});

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `pw:${req.user?.id ?? 'anon'}`,
  handler: (_req, res) =>
    res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many password attempts. Try again in 15 minutes.' } }),
});

profileRouter.post('/users/me/change-password', passwordLimiter, async (req, res) => {
  const body = parse(ChangePasswordSchema, req.body);
  const me = currentUser(req);
  const user = await prisma.user.findUnique({ where: { id: me.id }, select: { passwordHash: true, role: true } });
  if (!user) throw notFound('User');
  if (!(await verifyPassword(body.currentPassword, user.passwordHash))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are missing or invalid.', [{ field: 'currentPassword', message: 'Your current password is incorrect.' }]);
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(body.newPassword), passwordChangedAt: new Date() } });
    await tx.passwordResetToken.updateMany({ where: { userId: me.id, usedAt: null }, data: { usedAt: new Date() } });
    await logActivity(tx, { actorId: me.id, entityType: 'user', entityId: me.id, action: 'PASSWORD_CHANGED' });
  });
  // Older tokens (other browsers/devices) now fail; this browser gets a fresh one so it stays signed in.
  const token = await signToken({ sub: me.id, role: user.role });
  ok(res, { changed: true, token });
});
