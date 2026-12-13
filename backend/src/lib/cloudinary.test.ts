// Offline tests for the Cloudinary client (fetch is replaced; no network).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CloudinaryClient, CloudinaryError, cloudinarySignature } from './cloudinary.ts';

const SECRET = 'test-secret-value';
type Call = { url: string; fields: Record<string, string> };

function fakeFetch(respond: (call: Call) => { status: number; body: unknown } | Error) {
  const calls: Call[] = [];
  const impl = (async (url: string, init: { body: FormData }) => {
    const fields: Record<string, string> = {};
    for (const [k, v] of init.body.entries()) fields[k] = String(v);
    const call = { url, fields };
    calls.push(call);
    const r = respond(call);
    if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { impl, calls };
}
const client = (impl: typeof fetch) => new CloudinaryClient({ cloudName: 'democloud', apiKey: 'key123', apiSecret: SECRET, folder: 'ba-service-desk/avatars', fetchImpl: impl });

describe('cloudinarySignature', () => {
  it("matches the worked example in Cloudinary's documentation", () => {
    const sig = cloudinarySignature({ eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: '1315060510' }, 'abcd');
    assert.equal(sig, 'bfd09f95f331f558cbd1320e67aa8d488770583e');
  });
  it('is independent of parameter order and ignores empty values', () => {
    assert.equal(cloudinarySignature({ b: '2', a: '1', c: '' }, 's'), cloudinarySignature({ a: '1', b: '2' }, 's'));
  });
});

describe('CloudinaryClient.upload', () => {
  it('sends a signed upload into the avatar folder, never the secret, and returns the HTTPS URL and public ID', async () => {
    const { impl, calls } = fakeFetch(({ fields }) => ({ status: 200, body: { secure_url: `https://res.cloudinary.com/democloud/image/upload/v1/${fields.folder}/${fields.public_id}.webp`, public_id: `${fields.folder}/${fields.public_id}` } }));
    const out = await client(impl).upload(Buffer.from('fake'), 'image/png');
    const { url, fields } = calls[0]!;
    assert.equal(url, 'https://api.cloudinary.com/v1_1/democloud/image/upload');
    assert.equal(fields.folder, 'ba-service-desk/avatars');
    assert.match(fields.public_id!, /^[0-9a-f-]{36}$/);
    assert.equal(fields.format, 'webp');
    assert.match(fields.transformation!, /w_512,h_512/);
    assert.equal(fields.api_key, 'key123');
    assert.ok(fields.file!.startsWith('data:image/png;base64,'));
    assert.equal(Object.values(fields).some((v) => v.includes(SECRET)), false, 'secret must never be sent');
    const { signature } = fields;
    const signed = Object.fromEntries(Object.entries(fields).filter(([k]) => !['api_key', 'signature', 'file'].includes(k)));
    assert.equal(signature, cloudinarySignature(signed, SECRET));
    assert.ok(out.url.startsWith('https://'));
    assert.ok(out.publicId.startsWith('ba-service-desk/avatars/'));
  });

  it('generates a different public ID for every upload', async () => {
    const { impl, calls } = fakeFetch(({ fields }) => ({ status: 200, body: { secure_url: 'https://x/y.webp', public_id: `${fields.folder}/${fields.public_id}` } }));
    const c = client(impl);
    await c.upload(Buffer.from('a'), 'image/png');
    await c.upload(Buffer.from('b'), 'image/png');
    assert.notEqual(calls[0]!.fields.public_id, calls[1]!.fields.public_id);
  });

  it('turns API errors, timeouts and network failures into CloudinaryError without leaking the secret', async () => {
    for (const respond of [
      () => ({ status: 401, body: { error: { message: 'Invalid Signature' } } }),
      () => Object.assign(new Error('timeout'), { name: 'TimeoutError' }),
      () => new Error('ECONNRESET'),
      () => ({ status: 200, body: { secure_url: 'http://insecure/x.png', public_id: 'p' } }),
    ]) {
      const { impl } = fakeFetch(respond as never);
      await assert.rejects(client(impl).upload(Buffer.from('x'), 'image/png'), (e: unknown) => e instanceof CloudinaryError && !e.message.includes(SECRET));
    }
  });
});

describe('CloudinaryClient.destroy', () => {
  it('deletes only public IDs inside the avatar folder', async () => {
    const { impl, calls } = fakeFetch(() => ({ status: 200, body: { result: 'ok' } }));
    const c = client(impl);
    await c.destroy('ba-service-desk/avatars/abc');
    await c.destroy('someone-else/photo');
    await c.destroy('ba-service-desk/avatars/../../other');
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, 'https://api.cloudinary.com/v1_1/democloud/image/destroy');
    assert.equal(calls[0]!.fields.public_id, 'ba-service-desk/avatars/abc');
  });
  it('treats "not found" as already deleted and other results as errors', async () => {
    await client(fakeFetch(() => ({ status: 200, body: { result: 'not found' } })).impl).destroy('ba-service-desk/avatars/x');
    await assert.rejects(client(fakeFetch(() => ({ status: 200, body: { result: 'error' } })).impl).destroy('ba-service-desk/avatars/x'), CloudinaryError);
  });
  it('rejects an invalid configuration', () => {
    assert.throws(() => new CloudinaryClient({ cloudName: 'bad name!', apiKey: 'k', apiSecret: 's', folder: 'f' }), CloudinaryError);
    assert.throws(() => new CloudinaryClient({ cloudName: 'ok', apiKey: '', apiSecret: 's', folder: 'f' }), CloudinaryError);
  });
});
