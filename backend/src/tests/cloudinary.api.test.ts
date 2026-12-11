// API tests for profile photos in AVATAR_STORAGE=cloudinary mode, against a real PostgreSQL test
// database. Cloudinary itself is replaced by an in-memory fake (global fetch), so no account or
// network is needed and nothing is uploaded anywhere. Run with TEST_DATABASE_URL set (it is truncated).
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

const TEST_DB = process.env.TEST_DATABASE_URL;
const skip = !TEST_DB ? 'TEST_DATABASE_URL not set — Cloudinary-mode API tests skipped' : false;

describe('Profile photos with Cloudinary storage', { skip, concurrency: false }, async () => {
  process.env.DATABASE_URL = TEST_DB;
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-123';
  process.env.AVATAR_STORAGE = 'cloudinary';
  process.env.CLOUDINARY_CLOUD_NAME = 'fakecloud';
  process.env.CLOUDINARY_API_KEY = 'fake-key';
  process.env.CLOUDINARY_API_SECRET = 'fake-secret-never-sent';
  process.env.CLOUDINARY_FOLDER = 'ba-test/avatars';

  // ---- in-memory Cloudinary ----
  const assets = new Set<string>();
  const sentFields: Record<string, string>[] = [];
  let failUploads = false;
  globalThis.fetch = (async (input: string | URL, init?: { body?: FormData }) => {
    const url = String(input);
    const fields: Record<string, string> = {};
    for (const [k, v] of init?.body?.entries() ?? []) fields[k] = String(v);
    sentFields.push(fields);
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (url.endsWith('/image/upload')) {
      if (failUploads) return json(500, { error: { message: 'Simulated outage' } });
      const id = `${fields.folder}/${fields.public_id}`;
      assets.add(id);
      return json(200, { public_id: id, secure_url: `https://res.cloudinary.com/fakecloud/image/upload/v1/${id}.webp` });
    }
    if (url.endsWith('/image/destroy')) return json(200, { result: assets.delete(fields.public_id!) ? 'ok' : 'not found' });
    return json(404, {});
  }) as typeof fetch;

  const { default: request } = await import('supertest');
  const { createApp } = await import('../app.ts');
  const { prisma } = await import('../lib/prisma.ts');
  const { hashPassword } = await import('../lib/password.ts');
  const app = createApp();
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};

  const png = (w: number, h: number) => {
    const b = Buffer.alloc(64);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
    b.writeUInt32BE(13, 8);
    b.write('IHDR', 12, 'latin1');
    b.writeUInt32BE(w, 16);
    b.writeUInt32BE(h, 20);
    return b;
  };
  const upload = (who: string, bytes = png(300, 300), type = 'image/png') =>
    request(app).put('/api/users/me/avatar').set('Authorization', `Bearer ${tokens[who]}`).set('Content-Type', type).send(bytes);
  const remove = (who: string) => request(app).delete('/api/users/me/avatar').set('Authorization', `Bearer ${tokens[who]}`);
  const row = (who: string) => prisma.user.findUniqueOrThrow({ where: { id: ids[who] }, select: { avatarUrl: true, avatarStorageKey: true } });

  before(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE activity_log, resolution_confirmations, service_approvals, complaint_status_history, service_visits,
       complaint_assignments, complaints, service_contracts, installed_systems, properties, customers, users, sla_targets RESTART IDENTITY CASCADE`,
    );
    const hash = await hashPassword('Test@123456');
    for (const [key, role, availability] of [['admin', 'ADMIN', null], ['coord', 'COORDINATOR', null], ['tech', 'TECHNICIAN', 'AVAILABLE']] as const) {
      ids[key] = (await prisma.user.create({ data: { name: key, email: `${key}@cld.test`, passwordHash: hash, role, availability } })).id;
      tokens[key] = (await request(app).post('/api/auth/login').send({ email: `${key}@cld.test`, password: 'Test@123456' })).body.data.token;
    }
  });

  it('every role uploads to the configured folder; HTTPS URL and public ID are stored; secret never sent', async () => {
    for (const who of ['admin', 'coord', 'tech']) {
      const r = await upload(who);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.match(r.body.data.avatarUrl, /^https:\/\/res\.cloudinary\.com\/fakecloud\/.+\.webp$/);
      assert.equal('avatarStorageKey' in r.body.data, false, 'public ID is not exposed');
      const db = await row(who);
      assert.equal(db.avatarUrl, r.body.data.avatarUrl);
      assert.match(db.avatarStorageKey!, /^ba-test\/avatars\/[0-9a-f-]{36}$/);
      assert.ok(assets.has(db.avatarStorageKey!));
    }
    assert.equal(sentFields.some((f) => Object.values(f).some((v) => v.includes('fake-secret-never-sent'))), false);
    assert.ok(sentFields.every((f) => !f.upload_preset), 'no unsigned upload presets');
  });

  it('replacement uploads first, switches the database, then deletes the old Cloudinary image', async () => {
    const before = await row('tech');
    const r = await upload('tech', png(400, 400));
    assert.equal(r.status, 200);
    const after = await row('tech');
    assert.notEqual(after.avatarStorageKey, before.avatarStorageKey);
    assert.ok(assets.has(after.avatarStorageKey!));
    assert.equal(assets.has(before.avatarStorageKey!), false, 'old image deleted');
    assert.equal((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${tokens.tech}`)).body.data.avatarUrl, after.avatarUrl);
  });

  it('a Cloudinary outage returns 502 and keeps the existing photo', async () => {
    const before = await row('coord');
    failUploads = true;
    const r = await upload('coord');
    failUploads = false;
    assert.equal(r.status, 502);
    assert.equal(r.body.error.code, 'STORAGE_UNAVAILABLE');
    assert.equal(JSON.stringify(r.body).includes('fake-secret'), false);
    assert.deepEqual(await row('coord'), before);
    assert.ok(assets.has(before.avatarStorageKey!), 'existing image untouched');
  });

  it('invalid files are rejected before anything is sent to Cloudinary', async () => {
    const calls = sentFields.length;
    assert.equal((await upload('admin', Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(64)]), 'image/png')).status, 422);
    assert.equal((await upload('admin', Buffer.from('MZ'.padEnd(64, '\0')), 'image/jpeg')).status, 422);
    assert.equal((await upload('admin', Buffer.from('hello'), 'text/plain')).status, 415);
    assert.equal(sentFields.length, calls);
  });

  it('removal clears both database fields and deletes the Cloudinary image', async () => {
    const before = await row('admin');
    const r = await remove('admin');
    assert.equal(r.status, 200);
    assert.equal(r.body.data.avatarUrl, null);
    assert.deepEqual(await row('admin'), { avatarUrl: null, avatarStorageKey: null });
    assert.equal(assets.has(before.avatarStorageKey!), false);
  });

  it('a photo stored locally before the switch is still cleaned up on replacement (no foreign IDs deleted)', async () => {
    await prisma.user.update({ where: { id: ids.admin }, data: { avatarUrl: '/api/uploads/avatars/11111111-1111-4111-8111-111111111111.png', avatarStorageKey: '11111111-1111-4111-8111-111111111111.png' } });
    const destroyCalls = () => sentFields.filter((f) => f.public_id && !f.folder).length;
    const before = destroyCalls();
    const r = await upload('admin');
    assert.equal(r.status, 200);
    assert.equal(destroyCalls(), before, 'a local key is never sent to Cloudinary');
  });

  it('unauthenticated requests are rejected', async () => {
    assert.equal((await request(app).put('/api/users/me/avatar').set('Content-Type', 'image/png').send(png(100, 100))).status, 401);
    assert.equal((await request(app).delete('/api/users/me/avatar')).status, 401);
  });
});
