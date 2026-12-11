import { z } from 'zod';
import { passwordPolicy } from '../../lib/passwordPolicy.ts';

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

/** Strict: any other key (role, email, isActive, availability, id…) is rejected with 400. */
export const ProfileUpdateSchema = z
  .strictObject({
    name: z.string().trim().min(2, 'Enter at least 2 characters.').max(120).optional(),
    phone: z
      .preprocess(
        emptyToNull,
        z
          .string()
          .trim()
          .regex(/^\+?[0-9][0-9 -]{5,18}[0-9]$/, 'Enter a valid phone number (digits, spaces, hyphens, optional +).')
          .nullable(),
      )
      .optional(),
    bio: z.preprocess(emptyToNull, z.string().trim().max(280, 'Keep the bio to 280 characters.').nullable()).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to update.' });

export const ChangePasswordSchema = z
  .strictObject({
    currentPassword: z.string().min(1, 'Enter your current password.').max(128),
    newPassword: passwordPolicy,
    confirmPassword: z.string().max(128),
  })
  .refine((b) => b.newPassword === b.confirmPassword, { message: 'The new passwords do not match.', path: ['confirmPassword'] })
  .refine((b) => b.newPassword !== b.currentPassword, { message: 'Choose a password different from your current one.', path: ['newPassword'] });
