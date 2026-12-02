import { requireAuth } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { createItineraryEvent, getItineraryEvents } from '@/lib/db';
import { validateItineraryEventInput } from '@/lib/validate';

export async function POST(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  try {
    const { events } = await request.json();
    if (!Array.isArray(events) || events.length === 0) {
      return NextResponse.json({ error: 'No events provided' }, { status: 400 });
    }

    const colorMap: Record<string, string> = {
      general: '#0ea5e9',
      meal: '#f59e0b',
      activity: '#10b981',
      travel: '#8b5cf6',
      celebration: '#ef4444',
      rest: '#6b7280',
    };
    const checked = [];
    for (const [index, event] of events.entries()) {
      const category = event?.category || 'general';
      const result = validateItineraryEventInput({
        ...event,
        category,
        color: colorMap[category] || colorMap.general,
        created_by: 'PDF Import',
      });
      if (!result.valid) {
        return NextResponse.json({ error: `Event ${index + 1}: ${result.error}` }, { status: 400 });
      }
      checked.push(result.data);
    }

    const existing = await getItineraryEvents();
    let created = 0;
    let skipped = 0;

    for (const event of checked) {
      // Dedup: skip if an event with the same title AND overlapping time already exists
      const isDupe = existing.some((e) => {
        const titleMatch =
          e.title.toLowerCase().trim() === event.title.toLowerCase().trim();
        if (!titleMatch) return false;
        // Check time overlap: events overlap if one starts before the other ends and vice versa
        const eStart = new Date(e.start_time).getTime();
        const eEnd = new Date(e.end_time).getTime();
        const nStart = new Date(event.start_time).getTime();
        const nEnd = new Date(event.end_time).getTime();
        return nStart < eEnd && nEnd > eStart;
      });

      if (isDupe) {
        skipped++;
        continue;
      }

      existing.push(await createItineraryEvent(event));

      created++;
    }

    return NextResponse.json({ created, skipped, total: events.length });
  } catch (error) {
    console.error('Batch create error:', error);
    return NextResponse.json({ error: 'Failed to create events' }, { status: 500 });
  }
}
