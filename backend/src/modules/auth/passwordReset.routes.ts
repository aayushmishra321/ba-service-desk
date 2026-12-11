// Public password recovery endpoints (mounted under /api/auth, before authentication).
import { createHash } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../lib/errors.ts';
import { ok, parse } from '../../lib/http.ts';
import { passwordRecoveryEnabled } from '../../lib/mailer.ts';
import { ForgotPasswordSchema, ResetPasswordSchema, VerifyResetTokenSchema } from './passwordReset.schemas.ts';
import { GENERIC_FORGOT_MESSAGE, isResetTokenUsable, requestPasswordReset, resetPassword, runInBackground } from './passwordReset.service.ts';

export const passwordResetRouter = Router();

const limited = (message: string) => (_req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) =>
  res.status(429).json({ error: { code: 'RATE_LIMITED', message } });

/** Per client IP: 5 requests per 15 minutes. */
const forgotByIp = rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false, handler: limited('Too many reset requests. Try again in 15 minutes.') });
/** Per email address (hashed key): 3 requests per hour, so one inbox cannot be flooded from many IPs. */
const forgotByEmail = rateLimit({
  windowMs: 60 * 60_000,
  limit: 3,
  standardHeaders: false,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `fp:${createHash('sha256').update(email).digest('hex')}`;
  },
  handler: limited('Too many reset requests for this address. Try again later.'),
});
/** Per client IP for link checks and resets: 10 per 15 minutes (blocks token guessing). */
const resetByIp = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, handler: limited('Too many attempts. Try again in 15 minutes.') });

passwordResetRouter.post('/forgot-password', forgotByIp, forgotByEmail, async (req, res) => {
  const { email } = parse(ForgotPasswordSchema, req.body);
  if (!passwordRecoveryEnabled) {
    throw new AppError(503, 'RECOVERY_UNAVAILABLE', 'Password recovery by email is not set up yet. Ask your service manager to reset your password.');
  }
  // Respond the same way, at the same speed, for every address; the work happens afterwards.
  runInBackground(requestPasswordReset(email));
  ok(res, { message: GENERIC_FORGOT_MESSAGE });
});

passwordResetRouter.post('/reset-password/verify', resetByIp, async (req, res) => {
  const body = VerifyResetTokenSchema.safeParse(req.body);
  ok(res, { valid: body.success ? await isResetTokenUsable(body.data.token) : false });
});

passwordResetRouter.post('/reset-password', resetByIp, async (req, res) => {
  const body = parse(ResetPasswordSchema, req.body);
  await resetPassword(body.token, body.newPassword);
  ok(res, { reset: true });
});
