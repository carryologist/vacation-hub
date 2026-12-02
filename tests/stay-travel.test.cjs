// Run: node --test tests/stay-travel.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { NextRequest, NextResponse } = require('next/server');
const root = path.resolve(__dirname, '..');
function load(file, mocks = {}) {
  const filename = path.join(root, file);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = mod.require.bind(mod);
  mod.require = name => Object.hasOwn(mocks, name) ? mocks[name] : original(name);
  mod._compile(output, filename);
  return mod.exports;
}
const { validateLodgings } = load('lib/lodgings.ts');
const property = { name: 'Test Villa', type: 'resort', description: 'Two lines\nSecond line', address: 'Cabo', imageUrls: ['https://example.com/photo.jpg'], highlights: ['Private villa'], reservationNumber: '188746', registeredGuest: 'Test Guest', roomType: '4BR Bungalow', maximumCapacity: 8, guestNames: 'Guest One\nGuest Two', checkIn: '2026-12-19', checkOut: '2026-12-26' };
test('validates all reservation fields and permits clearing optional details', () => {
  assert.deepEqual(validateLodgings([property]), [property]);
  assert.deepEqual(validateLodgings([]), []);
  assert.equal(validateLodgings([{ ...property, passwordHash: 'injected' }])[0].passwordHash, undefined);
});
test('rejects unsafe URLs, malformed arrays, invalid dates, times and capacities', () => {
  for (const patch of [{ bookingUrl: 'javascript:alert(1)' }, { imageUrls: ['data:text/html,x'] }, { highlights: 'bad' }, { checkIn: '2026-02-30' }, { checkOut: '2026-12-18' }, { checkInTime: '25:00' }, { maximumCapacity: -1 }, { type: 'invalid' }, { name: '' }, { description: 'x'.repeat(5001) }]) {
    assert.throws(() => validateLodgings([{ ...property, ...patch }]), undefined, JSON.stringify(patch));
  }
});
test('lodging API rejects unauthenticated reads and updates without accessing storage', async () => {
  const route = load('app/api/lodgings/route.ts', {
    '@/lib/auth': { requireAuth: () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) },
    '@/lib/config': { getConfig: () => { throw new Error('must not access storage'); } },
    '@/lib/lodgings': { validateLodgings },
  });
  for (const method of ['GET', 'PUT']) assert.equal((await route[method](new NextRequest('http://localhost/api/lodgings/', { method }))).status, 401);
});
test('authenticated API validates input and updates only the lodgings config field', async () => {
  let saved;
  const config = { tripName: 'Keep me', passwordHash: 'keep private', lodgings: [property] };
  const route = load('app/api/lodgings/route.ts', {
    '@/lib/auth': { requireAuth: () => null },
    '@/lib/config': { getConfig: async () => config, saveConfig: async patch => { saved = patch; } },
    '@/lib/lodgings': { validateLodgings },
  });
  const request = body => new NextRequest('http://localhost/api/lodgings/', { method: 'PUT', body, headers: { 'Content-Type': 'application/json' } });
  assert.equal((await route.PUT(request('{'))).status, 400);
  assert.equal((await route.PUT(request(JSON.stringify({ lodgings: [{ ...property, bookingUrl: 'javascript:alert(1)' }] })))).status, 400);
  assert.equal(saved, undefined);
  assert.equal((await route.PUT(request(JSON.stringify({ lodgings: [property], tripName: 'injected' })))).status, 200);
  assert.deepEqual(saved, { lodgings: [property] });
  const get = await route.GET(new NextRequest('http://localhost/api/lodgings/'));
  assert.deepEqual(await get.json(), { lodgings: [property] });
});
test('formatted notes preserve existing lines and safely render supported Markdown', () => {
  const Component = load('components/FormattedText.tsx').default;
  const markup = renderToStaticMarkup(React.createElement(Component, { text: '## Flights\n**Outbound**\nSFO 7:00\nSJD 11:12\n\n- Passport\n- Sunscreen\n\n[Resort](https://example.com)\nteetimes@example.com\n<script>alert(1)</script>\n[Bad](javascript:alert)' }));
  assert.match(markup, /<h4[^>]*>Flights<\/h4>/);
  assert.match(markup, /<strong>Outbound<\/strong>/);
  assert.match(markup, /SFO 7:00<br\/>SJD 11:12/);
  assert.match(markup, /<ul[^>]*><li>Passport<\/li><li>Sunscreen<\/li><\/ul>/);
  assert.match(markup, /href="https:\/\/example.com"/);
  assert.match(markup, /href="mailto:teetimes@example.com"/);
  assert.doesNotMatch(markup, /<script|href="javascript:/);
});
test('map iframe origin matches the configured CSP and keeps the external map link', async () => {
  const Widget = load('components/GoogleMapsWidget.tsx').default;
  const config = load('next.config.ts').default;
  const markup = renderToStaticMarkup(React.createElement(Widget, { address: 'Cabo & Marina' }));
  const src = markup.match(/<iframe[^>]*src="([^"]+)"/)[1].replaceAll('&amp;', '&');
  const origin = new URL(src).origin;
  const headers = await config.headers();
  const csp = headers[0].headers.find(h => h.key === 'Content-Security-Policy').value;
  assert.ok(csp.split(';').find(v => v.trim().startsWith('frame-src ')).includes(origin));
  assert.equal(new URL(src).searchParams.get('q'), 'Cabo & Marina');
  assert.match(markup, /Open in Google Maps/);
});

test('incomplete formatting markers render without hanging', () => {
  const Component = load('components/FormattedText.tsx').default;
  const markup = renderToStaticMarkup(React.createElement(Component, { text: '## \n- \n1. \nEnd' }));
  assert.match(markup, /End/);
});
