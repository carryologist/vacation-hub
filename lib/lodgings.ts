import type { Lodging } from './config';

const types = ['hotel', 'airbnb', 'vrbo', 'house', 'resort', 'hostel', 'other'];
const fields = ['name', 'type', 'description', 'address', 'bookingUrl', 'checkIn', 'checkOut', 'checkInTime', 'checkOutTime', 'reservationNumber', 'registeredGuest', 'roomType', 'guestNames'] as const;

export function validateLodgings(input: unknown): Lodging[] {
  if (!Array.isArray(input) || input.length > 20) throw new Error('Provide a lodgings array with at most 20 properties.');
  return input.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`Property ${index + 1} is invalid.`);
    const clean: Record<string, unknown> = {};
    for (const field of fields) {
      const value = item[field];
      if (value === undefined) continue;
      if (typeof value !== 'string' || value.length > (['description', 'guestNames'].includes(field) ? 5000 : 1000)) throw new Error(`Invalid ${field}.`);
      clean[field] = value.replace(/<[^>]*>/g, '').trim();
    }
    if (!clean.name || !types.includes(clean.type as string)) throw new Error('Each property needs a name and valid type.');
    for (const field of ['description', 'address']) clean[field] ??= '';
    const httpUrl = (value: string) => {
      try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
    };
    if (clean.bookingUrl && !httpUrl(clean.bookingUrl as string)) throw new Error('Listing URL must use http or https.');
    for (const field of ['checkIn', 'checkOut']) {
      const value = clean[field] as string;
      if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) throw new Error(`Invalid ${field} date.`);
    }
    if (clean.checkIn && clean.checkOut && String(clean.checkOut) < String(clean.checkIn)) throw new Error('Check-out must be on or after check-in.');
    for (const field of ['checkInTime', 'checkOutTime']) {
      if (clean[field] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(clean[field] as string)) throw new Error(`Invalid ${field}.`);
    }
    for (const field of ['imageUrls', 'highlights']) {
      const values = item[field] ?? [];
      if (!Array.isArray(values) || values.length > 30 || values.some(v => typeof v !== 'string' || v.length > 1000)) throw new Error(`Invalid ${field}.`);
      clean[field] = values.map(v => v.replace(/<[^>]*>/g, '').trim()).filter(Boolean);
    }
    if ((clean.imageUrls as string[]).some(v => !httpUrl(v))) throw new Error('Image URLs must use http or https.');
    if (item.maximumCapacity !== undefined && item.maximumCapacity !== null && item.maximumCapacity !== '') {
      if (!Number.isInteger(item.maximumCapacity) || item.maximumCapacity < 1 || item.maximumCapacity > 1000) throw new Error('Maximum capacity must be a positive whole number.');
      clean.maximumCapacity = item.maximumCapacity;
    }
    return clean as unknown as Lodging;
  });
}
