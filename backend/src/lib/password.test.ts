import assert from 'node:assert/strict';
import { it } from 'node:test';
import { hashPassword, verifyPassword } from './password.ts';

it('hashes with a random salt and verifies only the right password', async () => {
  const a = await hashPassword('Demo@12345');
  const b = await hashPassword('Demo@12345');
  assert.notEqual(a, b, 'salts must differ');
  assert.match(a, /^scrypt\$32768\$8\$1\$/);
  assert.ok(!a.includes('Demo@12345'));
  assert.equal(await verifyPassword('Demo@12345', a), true);
  assert.equal(await verifyPassword('demo@12345', a), false);
  assert.equal(await verifyPassword('Demo@12345', 'not-a-hash'), false);
});
