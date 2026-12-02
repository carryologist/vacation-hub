import { NextRequest, NextResponse } from 'next/server';
import { getItineraryEvents } from '@/lib/db';
import { getConfig } from '@/lib/config';
import { generateICalendar, generateSingleEventIcs } from '@/lib/ical';
import { verifyAuthTokenNode } from '@/lib/auth';
import { verifyCalendarToken } from '@/lib/calendar-token';

export const dynamic = 'force-dynamic';

function isAuthenticated(request: NextRequest): boolean {
  const secret = process.env.VACATION_HUB_SECRET;
  if (!secret) return false;
  const authCookie = request.cookies.get('vacation-hub-auth');
  if (authCookie && verifyAuthTokenNode(authCookie.value, secret)) {
    return true;
  }
  return false;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const token = searchParams.get('token');

    const key = process.env.VACATION_HUB_CALENDAR_KEY || process.env.VACATION_HUB_SECRET;
    const session = isAuthenticated(request);
    if (!session && (!token || !key)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const config = await getConfig();
    if (!config?.setupComplete || !config.passwordHash ||
        (!session && !verifyCalendarToken(token!, key!, config.passwordHash))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const events = await getItineraryEvents();
    const tripName = config?.tripName ?? 'Trip';

    if (id) {
      // Single event download
      const event = events.find(e => String(e.id) === id);
      if (!event) {
        return NextResponse.json({ error: 'Event not found' }, { status: 404 });
      }
      const ics = generateSingleEventIcs(event, tripName, config?.timezone);
      return new Response(ics, {
        status: 200,
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': `attachment; filename="event-${id}.ics"`,
        'Cache-Control': 'private, no-store',
        },
      });
    }

    // Full calendar download/subscription
    const ics = generateICalendar(events, tripName, config?.timezone);
    return new Response(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="trip-itinerary.ics"',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error) {
    console.error('Error exporting itinerary:', error);
    return NextResponse.json({ error: 'Failed to export itinerary' }, { status: 500 });
  }
}
