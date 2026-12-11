import { z } from 'zod';

/** In .env files, `KEY=` gives an empty string; treat that as "not set" for optional settings. */
const blankAsUnset = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional());

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url().startsWith('postgres'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().regex(/^\d+[smhd]$/, 'Use a duration like 8h or 30m').default('8h'),
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  // Profile photos: 'local' (development; files under UPLOAD_DIR) or 'cloudinary' (persistent, for production).
  AVATAR_STORAGE: z.enum(['local', 'cloudinary']).default('local'),
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  CLOUDINARY_CLOUD_NAME: blankAsUnset(z.string().regex(/^[a-z0-9_-]+$/i)),
  CLOUDINARY_API_KEY: blankAsUnset(z.string().min(1)),
  CLOUDINARY_API_SECRET: blankAsUnset(z.string().min(1)),
  CLOUDINARY_FOLDER: z.string().regex(/^[a-z0-9_\/-]+$/i).default('ba-service-desk/avatars'),

  // Forgot-password email (SMTP). Recovery is enabled when SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM are all set.
  SMTP_HOST: blankAsUnset(z.string().trim().min(1)),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  SMTP_USER: blankAsUnset(z.string().trim().min(1)),
  SMTP_PASS: blankAsUnset(z.string().min(1)),
  SMTP_FROM: blankAsUnset(z.string().trim().min(3)),
  // Trusted base URL for links in emails (never taken from the request's Host header).
  FRONTEND_URL: z.string().url().default('http://localhost:5173').transform((v) => v.replace(/\/+$/, '')),
  PASSWORD_RESET_EXPIRY_MINUTES: z.coerce.number().int().min(5).max(60).default(15),
}).superRefine((e, ctx) => {
  const smtp = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'] as const;
  if (smtp.some((k) => e[k]) && !smtp.every((k) => e[k])) {
    for (const k of smtp) if (!e[k]) ctx.addIssue({ code: 'custom', path: [k], message: 'Set all of SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM (or none to disable password recovery)' });
  }
  if (e.NODE_ENV === 'production' && !e.FRONTEND_URL.startsWith('https://')) {
    ctx.addIssue({ code: 'custom', path: ['FRONTEND_URL'], message: 'Must be an https:// URL in production (it is used in password reset links)' });
  }
  if (e.AVATAR_STORAGE === 'cloudinary') {
    for (const k of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'] as const) {
      if (!e[k]) ctx.addIssue({ code: 'custom', path: [k], message: 'Required when AVATAR_STORAGE=cloudinary' });
    }
  }
});

export type Env = z.infer<typeof EnvSchema>;

function loadEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    // Print variable names and problems only — never values.
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    console.error(`Invalid environment configuration:\n${problems}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
