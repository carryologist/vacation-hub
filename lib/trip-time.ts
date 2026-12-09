/** Calendar labels are wall dates; event timestamps are instants in the trip zone. */
export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function tripDateTime(value: string | Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}

export function tripClock(value: string | Date, timeZone: string): { date: string; hour: number; minute: number } {
  const [date, time] = tripDateTime(value, timeZone).split('T');
  const [hour, minute] = time.split(':').map(Number);
  return { date, hour, minute };
}

export function formatTripTime(value: string | Date, timeZone: string): string {
  return new Date(value).toLocaleTimeString('en-US', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true });
}

/** Convert a datetime-local value in the trip zone to an ISO instant. */
export function tripInputToISO(value: string, timeZone: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Enter a valid date and time.');
  const wall = Date.parse(value + ':00Z');
  if (!Number.isFinite(wall)) throw new Error('Enter a valid date and time.');
  let instant = wall;
  for (let i = 0; i < 4; i++) {
    const displayed = tripDateTime(new Date(instant), timeZone);
    if (displayed === value) return new Date(instant).toISOString();
    instant += wall - Date.parse(displayed + ':00Z');
  }
  throw new Error('That local time does not exist in the trip timezone. Choose another time.');
}
