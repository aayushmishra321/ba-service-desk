import { z } from 'zod';
import { passwordPolicy } from '../../lib/passwordPolicy.ts';
import { RESET_TOKEN_PATTERN } from '../../lib/resetToken.ts';

export const ForgotPasswordSchema = z.strictObject({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
});

export const ResetTokenSchema = z.string().regex(RESET_TOKEN_PATTERN, 'This reset link is invalid or has expired.');

export const VerifyResetTokenSchema = z.strictObject({ token: ResetTokenSchema });

export const ResetPasswordSchema = z
  .strictObject({
    token: ResetTokenSchema,
    newPassword: passwordPolicy,
    confirmPassword: z.string().max(128),
  })
  .refine((b) => b.newPassword === b.confirmPassword, { message: 'The passwords do not match.', path: ['confirmPassword'] });
