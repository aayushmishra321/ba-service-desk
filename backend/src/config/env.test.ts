// Tests the environment schema (the variables below satisfy the required settings so the module loads).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://u:p@localhost:5432/db';
process.env.JWT_SECRET ??= 'x'.repeat(40);
const { EnvSchema } = await import('./env.ts');
const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db', JWT_SECRET: 'x'.repeat(40) };

describe('environment validation', () => {
  it('accepts a copied .env.example with blank optional values (Cloudinary and SMTP off)', () => {
    const r = EnvSchema.safeParse({ ...base, AVATAR_STORAGE: 'local', CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', SMTP_FROM: '' });
    assert.equal(r.success, true, JSON.stringify(r.error?.issues));
    assert.equal(r.data?.SMTP_HOST, undefined);
    assert.equal(r.data?.PASSWORD_RESET_EXPIRY_MINUTES, 15);
    assert.equal(r.data?.SMTP_SECURE, false);
  });
  it('requires Cloudinary credentials when AVATAR_STORAGE=cloudinary', () => {
    const r = EnvSchema.safeParse({ ...base, AVATAR_STORAGE: 'cloudinary', CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '' });
    assert.equal(r.success, false);
    assert.deepEqual(r.error!.issues.map((i) => i.path[0]).sort(), ['CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']);
  });
  it('requires all SMTP settings once any is set, and names the missing ones', () => {
    const r = EnvSchema.safeParse({ ...base, SMTP_HOST: 'smtp.gmail.com', SMTP_USER: 'me@example.com' });
    assert.equal(r.success, false);
    assert.deepEqual(r.error!.issues.map((i) => i.path[0]).sort(), ['SMTP_FROM', 'SMTP_PASS']);
    const ok = EnvSchema.safeParse({ ...base, SMTP_HOST: 'smtp.gmail.com', SMTP_USER: 'me@example.com', SMTP_PASS: 'app-password', SMTP_FROM: 'Desk <me@example.com>', SMTP_SECURE: 'true', SMTP_PORT: '465' });
    assert.equal(ok.success, true);
    assert.equal(ok.data?.SMTP_SECURE, true);
  });
  it('requires an https FRONTEND_URL in production and bounds the reset expiry', () => {
    assert.equal(EnvSchema.safeParse({ ...base, NODE_ENV: 'production', FRONTEND_URL: 'http://desk.example.com' }).success, false);
    assert.equal(EnvSchema.safeParse({ ...base, NODE_ENV: 'production', FRONTEND_URL: 'https://desk.example.com/' }).data?.FRONTEND_URL, 'https://desk.example.com');
    assert.equal(EnvSchema.safeParse({ ...base, PASSWORD_RESET_EXPIRY_MINUTES: '600' }).success, false);
  });
});
