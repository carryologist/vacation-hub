import assert from 'node:assert/strict';
import test from 'node:test';
import { createCalendarToken, verifyCalendarToken } from '../lib/calendar-token.ts';
import { calculateSettlement } from '../lib/settlement.ts';
import { addTripDays, tripInstant, tripWallTime, validTripDate } from '../lib/trip-time.ts';
import { tripBlob } from '../lib/trip-files.ts';
import { validateItineraryEventInput, validatePhotoInput } from '../lib/validate.ts';

test('calendar subscriptions expire and stop working when signing material changes', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  const token = createCalendarToken('calendar-key', 'trip-password-hash', now);

  assert.equal(verifyCalendarToken(token, 'calendar-key', 'trip-password-hash', now), true);
  assert.equal(verifyCalendarToken(token, 'calendar-key', 'trip-password-hash', now + 90 * 86_400_000), false);
  assert.equal(verifyCalendarToken(token, 'rotated-key', 'trip-password-hash', now), false);
  assert.equal(verifyCalendarToken(token, 'calendar-key', 'new-password-hash', now), false);
});

test('trip date and time round-trip independently of the viewer timezone', () => {
  const timezone = 'America/Los_Angeles';
  const instant = '2026-07-08T02:00:00.000Z';

  assert.equal(tripWallTime(instant, timezone), '2026-07-07T19:00');
  assert.equal(tripInstant('2026-07-07T19:00', timezone).toISOString(), instant);
  assert.equal(tripInstant('2026-03-08T02:30', timezone), null);
  assert.equal(tripInstant('2026-11-01T01:30', timezone).toISOString(), '2026-11-01T08:30:00.000Z');
  assert.equal(
    tripInstant('2026-11-01T01:30', timezone, '2026-11-01T09:30:00Z').toISOString(),
    '2026-11-01T09:30:00.000Z',
  );
  assert.equal(validTripDate('2026-02-30'), false);
  assert.equal(addTripDays('2026-12-31', 1), '2027-01-01');
});

test('itinerary validation requires explicit time zones and an increasing interval', () => {
  const event = {
    title: 'Dinner',
    start_time: '2026-07-07T19:00:00-07:00',
    end_time: '2026-07-07T20:00:00-07:00',
    category: 'meal',
    color: '#f59e0b',
  };
  assert.equal(validateItineraryEventInput(event).valid, true);
  assert.equal(validateItineraryEventInput({ ...event, end_time: event.start_time }).valid, false);
  assert.equal(validateItineraryEventInput({ ...event, start_time: '2026-07-07T21:00:00-07:00' }).valid, false);
  assert.equal(validateItineraryEventInput({ ...event, start_time: '2026-07-07T19:00' }).valid, false);
});

test('group settlement preserves cents, including for guests who paid nothing', () => {
  const result = calculateSettlement([
    { paid_by: 'Avery', amount: '20.00' },
    { paid_by: 'Blair', amount: 5.01 },
  ], 3);

  assert.deepEqual(result.members, ['Avery', 'Blair', 'Unnamed guest 1']);
  assert.equal(result.totals.Avery.share, 8.34);
  assert.deepEqual(result.settlements, [
    { from: 'Unnamed guest 1', to: 'Avery', amount: 8.33 },
    { from: 'Blair', to: 'Avery', amount: 3.33 },
  ]);
  assert.equal(calculateSettlement([], 2), null);
});

test('trip media accepts new private photos and only references the configured stores', (context) => {
  for (const [key, value] of Object.entries({
    PRIVATE_BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_example_fixture',
    LEGACY_PUBLIC_BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_legacy_fixture',
  })) {
    const previous = process.env[key];
    process.env[key] = value;
    context.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  const photo = 'https://example.private.blob.vercel-storage.com/photos/reunion.png';
  const legacy = 'https://legacy.public.blob.vercel-storage.com/receipt.pdf';

  assert.equal(validatePhotoInput({ filename: 'reunion.png', original_filename: 'reunion.png', public_url: photo }).valid, true);
  assert.equal(tripBlob(photo, 'photos')?.access, 'private');
  assert.equal(tripBlob(photo, 'receipts'), null);
  assert.equal(tripBlob(legacy, 'receipts')?.access, 'public');
  assert.equal(tripBlob(legacy, 'receipts', false), null);
  assert.equal(tripBlob('https://other.private.blob.vercel-storage.com/receipts/sample.pdf', 'receipts'), null);
});
