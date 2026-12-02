import { requireAuth } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { getItineraryEvent, getItineraryEvents, createItineraryEvent, updateItineraryEvent, deleteItineraryEvent } from '@/lib/db';
import { validateItineraryEventInput } from '@/lib/validate';

export async function GET(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  try {
    const events = await getItineraryEvents();
    return NextResponse.json(events);
  } catch (error) {
    console.error('Error fetching itinerary events:', error);
    return NextResponse.json({ error: 'Failed to fetch itinerary events' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  try {
    const raw = await request.json();
    const result = validateItineraryEventInput(raw);
    if (!result.valid) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    const event = await createItineraryEvent(result.data);
    return NextResponse.json(event);
  } catch (error) {
    console.error('Error creating itinerary event:', error);
    return NextResponse.json({ error: 'Failed to create itinerary event' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  try {
    const { id } = await request.json();
    if (!id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }
    const deleted = await deleteItineraryEvent(Number(id));
    if (!deleted) {
      return NextResponse.json({ error: 'Itinerary event not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting itinerary event:', error);
    return NextResponse.json({ error: 'Failed to delete itinerary event' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  try {
    const { id, ...rawData } = await request.json();
    const eventId = Number(id);
    if (!Number.isSafeInteger(eventId) || eventId <= 0) {
      return NextResponse.json({ error: 'Valid event ID required' }, { status: 400 });
    }
    const existing = await getItineraryEvent(eventId);
    if (!existing) return NextResponse.json({ error: 'Itinerary event not found' }, { status: 404 });

    const result = validateItineraryEventInput({
      ...existing,
      start_time: new Date(existing.start_time).toISOString(),
      end_time: new Date(existing.end_time).toISOString(),
      ...rawData,
    });
    if (!result.valid) return NextResponse.json({ error: result.error }, { status: 400 });

    const changes = Object.fromEntries(
      Object.entries(result.data).filter(([key]) => Object.hasOwn(rawData, key)),
    );
    const updated = await updateItineraryEvent(eventId, changes);
    if (!updated) {
      return NextResponse.json({ error: 'Event changed. Refresh and try again.' }, { status: 409 });
    }
    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating itinerary event:', error);
    return NextResponse.json({ error: 'Failed to update itinerary event' }, { status: 500 });
  }
}
