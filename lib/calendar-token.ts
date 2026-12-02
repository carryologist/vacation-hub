import { createHmac, timingSafeEqual } from 'node:crypto';

const SUBSCRIPTION_AGE = 90 * 24 * 60 * 60 * 1000;

function sign(expires: string, key: string, passwordHash: string) {
  return createHmac('sha256', key)
    .update(`calendar-subscription:v2:${passwordHash}:${expires}`)
    .digest();
}

export function createCalendarToken(key: string, passwordHash: string, now = Date.now()) {
  const expires = String(now + SUBSCRIPTION_AGE);
  return `${expires}.${sign(expires, key, passwordHash).toString('hex')}`;
}

export function verifyCalendarToken(token: string, key: string, passwordHash: string, now = Date.now()) {
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(token);
  if (!match || Number(match[1]) <= now) return false;
  return timingSafeEqual(Buffer.from(match[2], 'hex'), sign(match[1], key, passwordHash));
}
