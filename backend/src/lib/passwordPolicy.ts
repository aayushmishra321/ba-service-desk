import { z } from 'zod';

/** Password rules for new passwords (admin-created, admin reset, self-service change). */
export const passwordPolicy = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(128)
  .regex(/[A-Za-z]/, 'Include a letter.')
  .regex(/[0-9]/, 'Include a number.');
