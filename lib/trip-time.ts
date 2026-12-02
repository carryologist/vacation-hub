export const DEFAULT_TRIP_TIME_ZONE = 'America/New_York';

const clocks = new Map<string, Intl.DateTimeFormat>();
const offsets = new Map<string, Intl.DateTimeFormat>();
const DAY_MS = 86_400_000;

function clock(timeZone: string) {
  let formatter = clocks.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    clocks.set(timeZone, formatter);
  }
  return formatter;
}

export function validTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function validTripDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const instant = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === date;
}

export function tripWallTime(instant: Date | string, timeZone: string) {
  const { year, month, day, hour, minute } = Object.fromEntries(
    clock(timeZone).formatToParts(new Date(instant)).map(({ type, value }) => [type, value]),
  );
  return `${year.padStart(4, '0')}-${month}-${day}T${hour}:${minute}`;
}

export function tripInstant(wallTime: string, timeZone: string, previous?: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(wallTime)) return null;
  if (previous && tripWallTime(previous, timeZone) === wallTime) return new Date(previous);
  const nominal = Date.parse(`${wallTime}:00Z`);
  if (!Number.isFinite(nominal)) return null;

  let formatter = offsets.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' });
    offsets.set(timeZone, formatter);
  }
  // Try both sides of a clock change. Nonexistent wall times have no match.
  // For a newly entered repeated time, use the earlier occurrence.
  for (const day of [-1, 1]) {
    const sample = nominal + day * DAY_MS;
    const offset = formatter.formatToParts(sample).find(({ type }) => type === 'timeZoneName')?.value;
    if (!offset) continue;
    const instant = new Date(`${wallTime}:00${offset === 'GMT' ? 'Z' : offset.slice(3)}`);
    if (Number.isFinite(instant.getTime()) && tripWallTime(instant, timeZone) === wallTime) return instant;
  }
  return null;
}

export function addTripDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
