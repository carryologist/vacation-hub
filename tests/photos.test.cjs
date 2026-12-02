const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { NextRequest, NextResponse } = require('next/server');
const root = path.resolve(__dirname, '..');
function load(file, mocks = {}) {
  const filename = path.join(root, file);
  const mod = new Module(filename, module);
  mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = mod.require.bind(mod);
  mod.require = name => Object.hasOwn(mocks, name) ? mocks[name] : original(name);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
  return mod.exports;
}
const storage = load('lib/photo-storage.ts');
const privateUrl = 'https://store.private.blob.vercel-storage.com/photos/test.jpg';
const publicUrl = 'https://store.public.blob.vercel-storage.com/photos/test.jpg';
const request = id => new NextRequest(`http://localhost/api/photos/file/?id=${id}`);
function route({ auth = true, photo = { public_url: privateUrl }, read = async () => null, lookup } = {}) {
  return load('app/api/photos/file/route.ts', {
    '@/lib/auth': { requireAuth: () => auth ? null : NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) },
    '@/lib/db': { getPhotoById: lookup ?? (async () => photo) },
    '@/lib/photo-storage': storage,
    '@vercel/blob': { get: read },
  });
}
test('photo validation accepts exact public/private Blob hosts and rejects lookalikes', () => {
  const { validatePhotoInput } = load('lib/validate.ts', { './photo-storage': storage });
  for (const url of [privateUrl, publicUrl]) assert.equal(validatePhotoInput({ filename: 'test.jpg', original_filename: 'test.jpg', public_url: url }).valid, true);
  for (const url of ['https://store.private.blob.vercel-storage.com.evil.test/a', 'https://evil.test/x.public.blob.vercel-storage.com', 'http://store.private.blob.vercel-storage.com/x', 'https://user:pass@store.private.blob.vercel-storage.com/x']) assert.equal(storage.blobAccessFromUrl(url), null);
});
test('photo bytes require authentication before storage/database access', async () => {
  const handler = route({ auth: false, lookup: () => { throw new Error('Must not lookup'); } });
  assert.equal((await handler.GET(request(1))).status, 401);
});
test('photo route validates IDs and handles missing metadata/files', async () => {
  assert.equal((await route().GET(request('bad'))).status, 400);
  assert.equal((await route({ photo: null }).GET(request(1))).status, 404);
  assert.equal((await route().GET(request(1))).status, 404);
  assert.equal((await route({ photo: { public_url: 'https://evil.test/x' } }).GET(request(1))).status, 400);
});
test('private and public photo bytes stream through authenticated endpoint without shared caching', async () => {
  for (const [url, access] of [[privateUrl, 'private'], [publicUrl, 'public']]) {
    const handler = route({ photo: { public_url: url }, read: async (actual, options) => {
      assert.equal(actual, url); assert.equal(options.access, access);
      return { statusCode: 200, stream: new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2, 3])); c.close(); } }), blob: { contentType: 'image/jpeg', size: 3 } };
    } });
    const response = await handler.GET(request(1));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(response.headers.get('Content-Type'), 'image/jpeg');
    assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [1, 2, 3]);
  }
});
test('storage failures and non-image payloads are reported rather than served as images', async () => {
  assert.equal((await route({ read: async () => { throw new Error('Storage down'); } }).GET(request(1))).status, 502);
  assert.equal((await route({ read: async () => ({ statusCode: 200, blob: { contentType: 'text/html' } }) }).GET(request(1))).status, 415);
});
test('upload configuration infers private access from saved photo without exposing tokens', async () => {
  const old = process.env.BLOB_ACCESS; delete process.env.BLOB_ACCESS;
  try {
    const uploadRoute = load('app/api/photos/upload/route.ts', {
      '@vercel/blob/client': { handleUpload: () => {} },
      '@/lib/auth': { requireAuth: () => null },
      '@/lib/db': { getPhotos: async () => [{ public_url: privateUrl }] },
      '@/lib/photo-storage': storage,
    });
    const response = await uploadRoute.GET(new NextRequest('http://localhost/api/photos/upload/'));
    assert.deepEqual(await response.json(), { access: 'private' });
  } finally { if (old === undefined) delete process.env.BLOB_ACCESS; else process.env.BLOB_ACCESS = old; }
});
