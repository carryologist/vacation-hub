const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.resolve(__dirname, '../lib/trip-time.ts');
const mod = new Module(filename, module);
mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { tripClock, tripDateTime, tripInputToISO, formatTripTime, localDateKey } = mod.exports;
const dinner = '2026-12-24T01:00:00.000Z';
test('Cabo dinner belongs to Dec 23 at 6 PM, even though stored UTC date is Dec 24', () => {
  for (const host of ['UTC', 'America/Los_Angeles', 'Asia/Tokyo']) {
    const old = process.env.TZ; process.env.TZ = host;
    try {
      assert.deepEqual(tripClock(dinner, 'America/Mazatlan'), { date: '2026-12-23', hour: 18, minute: 0 });
      assert.equal(formatTripTime(dinner, 'America/Mazatlan'), '6:00 PM');
      assert.equal(localDateKey(new Date(2026, 11, 23)), '2026-12-23');
    } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; }
  }
});
test('editing a Cabo event round-trips its instant and creating a slot uses Cabo time', () => {
  assert.equal(tripDateTime(dinner, 'America/Mazatlan'), '2026-12-23T18:00');
  assert.equal(tripInputToISO('2026-12-23T18:00', 'America/Mazatlan'), dinner);
  assert.equal(tripInputToISO('2026-12-21T06:45', 'America/Mazatlan'), '2026-12-21T13:45:00.000Z');
});
test('input conversion handles DST offsets and rejects nonexistent local times', () => {
  assert.equal(tripInputToISO('2026-07-01T18:00', 'America/New_York'), '2026-07-01T22:00:00.000Z');
  assert.equal(tripInputToISO('2026-12-01T18:00', 'America/New_York'), '2026-12-01T23:00:00.000Z');
  assert.throws(() => tripInputToISO('2026-03-08T02:30', 'America/New_York'));
  assert.throws(() => tripInputToISO('2026-02-30T18:00', 'UTC'));
});
