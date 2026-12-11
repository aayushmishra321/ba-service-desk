// Forgot-password flow. Rules: tokens are random, hashed at rest, expire after
// PASSWORD_RESET_EXPIRY_MINUTES, work once, and a new request voids older ones. Responses never reveal
// whether an email exists or an account is disabled. Tokens, passwords and emails are never logged.
import { env } from '../../config/env.ts';
import { logActivity } from '../../lib/activity.ts';
import { passwordResetEmail } from '../../lib/emailTemplates.ts';
import { AppError } from '../../lib/errors.ts';
import { logger } from '../../lib/logger.ts';
import { mailer } from '../../lib/mailer.ts';
import { hashPassword } from '../../lib/password.ts';
import { prisma } from '../../lib/prisma.ts';
import { generateResetToken, hashResetToken } from '../../lib/resetToken.ts';

export const GENERIC_FORGOT_MESSAGE = 'If an account exists with this email address, a password reset link will be sent.';
export const invalidResetLink = () => new AppError(400, 'INVALID_RESET_TOKEN', 'This reset link is invalid or has expired. Request a new one.');

// Work started after the response is sent (so timing does not reveal whether the email exists).
const jobs = new Set<Promise<void>>();
export function runInBackground(job: Promise<void>) {
  jobs.add(job);
  void job.finally(() => jobs.delete(job));
}
/** For tests: wait until queued reset emails have been processed. */
export async function settleBackgroundJobs() {
  await Promise.allSettled([...jobs]);
}

export async function requestPasswordReset(email: string): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, isActive: true } });
    if (!user || !user.isActive) return; // same outward result as success

    const { token, tokenHash } = generateResetToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + env.PASSWORD_RESET_EXPIRY_MINUTES * 60_000);
    await prisma.$transaction(async (tx) => {
      // Only the newest link works: void any earlier unused ones.
      await tx.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: now } });
      await tx.passwordResetToken.create({ data: { userId: user.id, tokenHash, expiresAt, createdAt: now } });
      await logActivity(tx, { actorId: user.id, entityType: 'user', entityId: user.id, action: 'PASSWORD_RESET_REQUESTED' });
    });

    const link = `${env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(token)}`;
    await mailer.send({ to: user.email, ...passwordResetEmail({ name: user.name, link, expiresInMinutes: env.PASSWORD_RESET_EXPIRY_MINUTES }) });
    logger.info({ userId: user.id }, 'Password reset email sent');
  } catch (err) {
    // Log the failure without the token, the link or the email address.
    logger.error({ reason: err instanceof Error ? err.message : 'unknown' }, 'Password reset request could not be completed');
  }
}

async function findUsableToken(token: string) {
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true, user: { select: { isActive: true } } },
  });
  if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now() || !row.user.isActive) return null;
  return row;
}

export async function isResetTokenUsable(token: string): Promise<boolean> {
  return (await findUsableToken(token)) !== null;
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const row = await findUsableToken(token);
  if (!row) throw invalidResetLink();
  const passwordHash = await hashPassword(newPassword); // outside the transaction (scrypt is slow)
  await prisma.$transaction(async (tx) => {
    const now = new Date();
    // Atomic single use: only one request can flip used_at from NULL, even if two arrive together.
    const claimed = await tx.passwordResetToken.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) throw invalidResetLink();
    const user = await tx.user.findUnique({ where: { id: row.userId }, select: { isActive: true } });
    if (!user?.isActive) throw invalidResetLink();
    // passwordChangedAt makes every existing login token invalid (checked in the auth middleware).
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash, passwordChangedAt: now } });
    await tx.passwordResetToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: now } });
    await logActivity(tx, { actorId: row.userId, entityType: 'user', entityId: row.userId, action: 'PASSWORD_RESET_COMPLETED' });
  });
}
