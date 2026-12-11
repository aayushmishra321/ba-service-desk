// API tests for forgot/reset password against a real PostgreSQL test database.
// Email delivery is captured by replacing mailer.send, so no message is sent to anyone.
// Run with TEST_DATABASE_URL set (the database is truncated).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { before, describe, it } from 'node:test';

const TEST_DB = process.env.TEST_DATABASE_URL;
const skip = !TEST_DB ? 'TEST_DATABASE_URL not set — password reset API tests skipped' : false;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Password recovery API', { skip, concurrency: false }, async () => {
  process.env.DATABASE_URL = TEST_DB;
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-123';
  process.env.TRUST_PROXY = '1'; // lets each test use its own client IP via X-Forwarded-For
  process.env.AVATAR_STORAGE = 'local';
  process.env.SMTP_HOST = 'smtp.test.invalid';
  process.env.SMTP_USER = 'desk@test.invalid';
  process.env.SMTP_PASS = 'not-a-real-password';
  process.env.SMTP_FROM = 'BA Service Desk <desk@test.invalid>';
  process.env.FRONTEND_URL = 'http://localhost:5173';
  process.env.PASSWORD_RESET_EXPIRY_MINUTES = '15';

  const { default: request } = await import('supertest');
  const { createApp } = await import('../app.ts');
  const { prisma } = await import('../lib/prisma.ts');
  const { hashPassword } = await import('../lib/password.ts');
  const { mailer } = await import('../lib/mailer.ts');
  const { settleBackgroundJobs, GENERIC_FORGOT_MESSAGE } = await import('../modules/auth/passwordReset.service.ts');
  const app = createApp();

  const outbox: { to: string; subject: string; text: string; html: string }[] = [];
  mailer.send = async (msg) => {
    outbox.push(msg);
  };

  const PASSWORD = 'Test@123456';
  const ids: Record<string, string> = {};
  const sessions: Record<string, string> = {};
  let ipCounter = 0;
  const freshIp = () => `10.0.${Math.floor(++ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
  const email = (key: string) => `${key}@reset.test`;

  async function forgot(address: string, ip = freshIp()) {
    const res = await request(app).post('/api/auth/forgot-password').set('X-Forwarded-For', ip).send({ email: address });
    await settleBackgroundJobs();
    return res;
  }
  const tokenFrom = (msg: { text: string }) => /token=([A-Za-z0-9_-]{43})/.exec(msg.text)?.[1] ?? '';
  const lastTokenFor = (key: string) => tokenFrom([...outbox].reverse().find((m) => m.to === email(key))!);
  const verify = (token: string) => request(app).post('/api/auth/reset-password/verify').set('X-Forwarded-For', freshIp()).send({ token });
  const reset = (token: string, pw = 'Brand-new-pass1', confirm = pw) =>
    request(app).post('/api/auth/reset-password').set('X-Forwarded-For', freshIp()).send({ token, newPassword: pw, confirmPassword: confirm });
  const login = (key: string, pw: string) => request(app).post('/api/auth/login').set('X-Forwarded-For', freshIp()).send({ email: email(key), password: pw });

  before(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE password_reset_tokens, activity_log, resolution_confirmations, service_approvals, complaint_status_history, service_visits,
       complaint_assignments, complaints, service_contracts, installed_systems, properties, customers, users, sla_targets RESTART IDENTITY CASCADE`,
    );
    const hash = await hashPassword(PASSWORD);
    const users = [
      ['admin', 'ADMIN', null, true],
      ['coord', 'COORDINATOR', null, true],
      ['tech', 'TECHNICIAN', 'AVAILABLE', true],
      ['tech2', 'TECHNICIAN', 'AVAILABLE', true],
      ['disabled', 'TECHNICIAN', 'OFF_DUTY', false],
    ] as const;
    for (const [key, role, availability, isActive] of users) {
      ids[key] = (await prisma.user.create({ data: { name: `User ${key}`, email: email(key), passwordHash: hash, role, availability, isActive } })).id;
      if (isActive) sessions[key] = (await login(key, PASSWORD)).body.data.token;
    }
  });

  it('all three roles receive a reset link; only a hash is stored; the response is generic', async () => {
    for (const key of ['admin', 'coord', 'tech']) {
      const res = await forgot(email(key).toUpperCase()); // case-insensitive
      assert.equal(res.status, 200);
      assert.equal(res.body.data.message, GENERIC_FORGOT_MESSAGE);
      const msg = outbox.at(-1)!;
      assert.equal(msg.to, email(key));
      assert.match(msg.text, /^Hello User /);
      const token = tokenFrom(msg);
      assert.match(msg.html, new RegExp(`http://localhost:5173/reset-password\\?token=${token}`));
      const rows = await prisma.passwordResetToken.findMany({ where: { userId: ids[key] } });
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.tokenHash, sha256(token));
      assert.notEqual(rows[0]!.tokenHash, token);
      const minutes = (rows[0]!.expiresAt.getTime() - rows[0]!.createdAt.getTime()) / 60_000;
      assert.equal(minutes, 15);
      assert.equal(JSON.stringify(res.body).includes(token), false);
    }
  });

  it('unknown and disabled accounts get the identical response and no email', async () => {
    const before = outbox.length;
    const tokensBefore = await prisma.passwordResetToken.count();
    const unknown = await forgot('nobody@reset.test');
    const disabled = await forgot(email('disabled'));
    assert.deepEqual([unknown.status, disabled.status], [200, 200]);
    assert.deepEqual(unknown.body, disabled.body);
    assert.equal(unknown.body.data.message, GENERIC_FORGOT_MESSAGE);
    assert.equal(outbox.length, before);
    assert.equal(await prisma.passwordResetToken.count(), tokensBefore);
  });

  it('invalid, malformed and mismatched requests are rejected', async () => {
    const random = 'A'.repeat(43);
    assert.equal((await verify(random)).body.data.valid, false);
    assert.equal((await verify('nope')).body.data.valid, false);
    const r1 = await reset(random);
    assert.equal(r1.status, 400);
    assert.equal(r1.body.error.code, 'INVALID_RESET_TOKEN');
    assert.equal((await reset('../../etc/passwd')).status, 400);
    const mismatch = await reset(lastTokenFor('coord'), 'Brand-new-pass1', 'Different-pass1');
    assert.equal(mismatch.status, 400);
    assert.equal(mismatch.body.error.details[0].field, 'confirmPassword');
    const weak = await reset(lastTokenFor('coord'), 'short1');
    assert.equal(weak.status, 400);
    assert.equal((await verify(lastTokenFor('coord'))).body.data.valid, true, 'rejected attempts do not consume the token');
  });

  it('a successful reset changes the password, signs out old sessions and cannot be reused', async () => {
    const token = lastTokenFor('coord');
    await sleep(1100); // login tokens have 1-second resolution
    const res = await reset(token);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${sessions.coord}`)).status, 401, 'old session revoked');
    assert.equal((await login('coord', PASSWORD)).status, 401, 'old password rejected');
    assert.equal((await login('coord', 'Brand-new-pass1')).status, 200, 'new password works');
    assert.equal((await reset(token, 'Another-pass22')).status, 400, 'link is single-use');
    assert.equal((await verify(token)).body.data.valid, false);
    const row = await prisma.passwordResetToken.findFirstOrThrow({ where: { userId: ids.coord } });
    assert.ok(row.usedAt);
    assert.ok(await prisma.activityLog.findFirst({ where: { entityId: ids.coord, action: 'PASSWORD_RESET_COMPLETED' } }));
  });

  it('a new request voids the previous link; expired links are rejected', async () => {
    const first = lastTokenFor('tech');
    await forgot(email('tech'));
    const second = lastTokenFor('tech');
    assert.notEqual(first, second);
    assert.equal((await verify(first)).body.data.valid, false, 'older link voided');
    assert.equal((await verify(second)).body.data.valid, true);
    await prisma.passwordResetToken.updateMany({ where: { tokenHash: sha256(second) }, data: { expiresAt: new Date(Date.now() - 1000), createdAt: new Date(Date.now() - 16 * 60_000) } });
    assert.equal((await verify(second)).body.data.valid, false);
    assert.equal((await reset(second)).status, 400, 'expired link rejected');
    assert.equal((await login('tech', PASSWORD)).status, 200, 'password unchanged');
  });

  it('a link stops working if the account is disabled before it is used', async () => {
    const token = lastTokenFor('admin');
    await prisma.user.update({ where: { id: ids.admin }, data: { isActive: false } });
    const res = await reset(token);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'INVALID_RESET_TOKEN', 'same error as any invalid link (status not revealed)');
    await prisma.user.update({ where: { id: ids.admin }, data: { isActive: true } });
  });

  it('an administrator reset or a profile password change voids outstanding links', async () => {
    await forgot(email('tech2'));
    const token = lastTokenFor('tech2');
    const adminSession = (await login('admin', PASSWORD)).body.data.token;
    const r = await request(app).post(`/api/users/${ids.tech2}/reset-password`).set('Authorization', `Bearer ${adminSession}`).send({ password: 'Admin-set-pass1' });
    assert.equal(r.status, 200);
    assert.equal(JSON.stringify(r.body).includes('scrypt$'), false, 'no hash in the response');
    assert.equal((await verify(token)).body.data.valid, false);
  });

  it('rate-limits by client IP and by email address', async () => {
    const ip = '203.0.113.7';
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await forgot(`flood${i}@reset.test`, ip)).status);
    assert.deepEqual(statuses.slice(0, 5), [200, 200, 200, 200, 200]);
    assert.equal(statuses[5], 429);
    const perEmail: number[] = [];
    for (let i = 0; i < 4; i++) perEmail.push((await forgot('target@reset.test')).status); // a different IP each time
    assert.equal(perEmail[3], 429);
  });
});
