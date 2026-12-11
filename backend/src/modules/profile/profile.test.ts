// Unit tests for the My Profile feature's pure parts (no database or HTTP server needed).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AVATAR_MAX_BYTES, checkAvatarImage } from '../../lib/image.ts';
import { issuedBeforePasswordChange } from '../../lib/session.ts';
import { ChangePasswordSchema, ProfileUpdateSchema } from './profile.schemas.ts';

// ---- minimal but structurally valid image headers ----
function pngHeader(w: number, h: number) {
  const b = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}
function jpegHeader(w: number, h: number) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(h, 5);
  sof.writeUInt16BE(w, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.alloc(16)]);
}
function webpVp8x(w: number, h: number) {
  const b = Buffer.alloc(40);
  b.write('RIFF', 0, 'latin1');
  b.writeUInt32LE(32, 4);
  b.write('WEBP', 8, 'latin1');
  b.write('VP8X', 12, 'latin1');
  b.writeUInt32LE(10, 16);
  b.writeUIntLE(w - 1, 24, 3);
  b.writeUIntLE(h - 1, 27, 3);
  return b;
}
function webpLossless(w: number, h: number) {
  const b = Buffer.alloc(40);
  b.write('RIFF', 0, 'latin1');
  b.write('WEBP', 8, 'latin1');
  b.write('VP8L', 12, 'latin1');
  b[20] = 0x2f;
  b.writeUInt32LE(((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14), 21);
  return b;
}

describe('checkAvatarImage', () => {
  it('accepts PNG, JPEG and WebP and reads their dimensions from the bytes', () => {
    const cases = [
      [pngHeader(640, 480), 'image/png', 'png', 640, 480],
      [jpegHeader(800, 600), 'image/jpeg', 'jpeg', 800, 600],
      [webpVp8x(512, 512), 'image/webp', 'webp', 512, 512],
      [webpLossless(300, 200), 'image/webp', 'webp', 300, 200],
    ] as const;
    for (const [bytes, mime, type, w, h] of cases) {
      const r = checkAvatarImage(bytes, mime);
      assert.equal(r.ok, true, `${type} should pass`);
      if (r.ok) assert.deepEqual([r.image.type, r.image.width, r.image.height], [type, w, h]);
    }
  });

  it('rejects unsupported and non-image content', () => {
    const gif = Buffer.concat([Buffer.from('GIF89a', 'latin1'), Buffer.alloc(40)]);
    const exe = Buffer.concat([Buffer.from('MZ', 'latin1'), Buffer.alloc(200)]);
    const php = Buffer.from('<?php system($_GET["c"]); ?>'.padEnd(80, ' '), 'latin1');
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf8');
    for (const [name, bytes] of [['gif', gif], ['exe', exe], ['php', php], ['svg', svg]] as const) {
      assert.equal(checkAvatarImage(bytes).ok, false, `${name} must be rejected`);
    }
    assert.equal(checkAvatarImage(Buffer.alloc(0)).ok, false, 'empty file');
  });

  it('rejects content that does not match the declared type', () => {
    const r = checkAvatarImage(pngHeader(100, 100), 'image/jpeg');
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.reason, /does not match/);
  });

  it('rejects files over 5 MB and images that are too small or too large', () => {
    const big = Buffer.concat([pngHeader(100, 100), Buffer.alloc(AVATAR_MAX_BYTES)]);
    assert.equal(checkAvatarImage(big, 'image/png').ok, false);
    assert.equal(checkAvatarImage(pngHeader(16, 16), 'image/png').ok, false);
    assert.equal(checkAvatarImage(pngHeader(9000, 100), 'image/png').ok, false);
  });
});

describe('ProfileUpdateSchema (allowlisted self-service fields)', () => {
  it('accepts name, phone and bio, and turns blank optional values into null', () => {
    const r = ProfileUpdateSchema.parse({ name: '  Ananya Rao ', phone: '', bio: '  ' });
    assert.deepEqual(r, { name: 'Ananya Rao', phone: null, bio: null });
    assert.equal(ProfileUpdateSchema.parse({ phone: '+91 98200 12345' }).phone, '+91 98200 12345');
  });

  it('rejects any attempt to set role, email, status, availability or id', () => {
    for (const extra of [{ role: 'ADMIN' }, { email: 'x@y.z' }, { isActive: true }, { availability: 'AVAILABLE' }, { id: 'someone-else' }, { passwordHash: 'x' }]) {
      assert.equal(ProfileUpdateSchema.safeParse({ name: 'Valid Name', ...extra }).success, false, `must reject ${Object.keys(extra)[0]}`);
    }
  });

  it('validates phone format, name length and bio length, and rejects an empty update', () => {
    assert.equal(ProfileUpdateSchema.safeParse({ phone: 'call me' }).success, false);
    assert.equal(ProfileUpdateSchema.safeParse({ name: 'A' }).success, false);
    assert.equal(ProfileUpdateSchema.safeParse({ bio: 'x'.repeat(281) }).success, false);
    assert.equal(ProfileUpdateSchema.safeParse({}).success, false);
  });
});

describe('ChangePasswordSchema', () => {
  const ok = { currentPassword: 'Demo@12345', newPassword: 'NewPassw0rd!', confirmPassword: 'NewPassw0rd!' };
  it('accepts a valid change', () => assert.equal(ChangePasswordSchema.safeParse(ok).success, true));
  it('rejects mismatched confirmation, reuse of the current password and weak passwords', () => {
    assert.equal(ChangePasswordSchema.safeParse({ ...ok, confirmPassword: 'Different1x' }).success, false);
    assert.equal(ChangePasswordSchema.safeParse({ ...ok, newPassword: 'Demo@12345', confirmPassword: 'Demo@12345' }).success, false);
    assert.equal(ChangePasswordSchema.safeParse({ ...ok, newPassword: 'short1', confirmPassword: 'short1' }).success, false);
    assert.equal(ChangePasswordSchema.safeParse({ ...ok, newPassword: 'nodigitsatall', confirmPassword: 'nodigitsatall' }).success, false);
  });
});

describe('issuedBeforePasswordChange', () => {
  const changed = new Date('2026-12-12T10:00:00.500Z');
  const at = (iso: string) => Math.floor(Date.parse(iso) / 1000);
  it('rejects tokens issued before the change and accepts ones issued at or after it', () => {
    assert.equal(issuedBeforePasswordChange(at('2026-12-12T09:59:59Z'), changed), true);
    assert.equal(issuedBeforePasswordChange(at('2026-12-12T10:00:00Z'), changed), false);
    assert.equal(issuedBeforePasswordChange(at('2026-12-12T10:05:00Z'), changed), false);
  });
  it('accepts any token when the password was never changed', () => {
    assert.equal(issuedBeforePasswordChange(0, null), false);
  });
});
