import { requireAuth } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { getActivitySuggestions, createActivitySuggestion, deleteActivitySuggestion } from '@/lib/db';
import { sql } from '@vercel/postgres';
import { validateActivityInput, sanitizePartialUpdate, ACTIVITY_FIELD_LIMITS } from '@/lib/validate';

export async function GET(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  try {
    const suggestions = await getActivitySuggestions();
    return NextResponse.json(suggestions);
  } catch (error) {
    console.error('Error fetching activities:', error);
    return NextResponse.json({ error: 'Failed to fetch activities' }, { status: 500 });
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
    const deleted = await deleteActivitySuggestion(Number(id));
    if (!deleted) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting activity:', error);
    return NextResponse.json({ error: 'Failed to delete activity' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  try {
    const { id, ...rawData } = await request.json();
    if (!id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }
    const data = sanitizePartialUpdate(rawData, ACTIVITY_FIELD_LIMITS);
    await sql`UPDATE activity_suggestions SET 
      title = COALESCE(${(data.title as string) || null}, title),
      description = COALESCE(${(data.description as string) || null}, description),
      location = COALESCE(${(data.location as string) || null}, location),
      url = COALESCE(${(data.url as string) || null}, url),
      suggested_by = COALESCE(${(data.suggested_by as string) || null}, suggested_by)
    WHERE id = ${Number(id)}`;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating activity:', error);
    return NextResponse.json({ error: 'Failed to update activity' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  try {
    const raw = await request.json();
    const result = validateActivityInput(raw);
    if (!result.valid) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    const data = result.data;

    const suggestion = await createActivitySuggestion(data);

    return NextResponse.json(suggestion);
  } catch (error) {
    console.error('Error creating activity:', error);
    return NextResponse.json({ error: 'Failed to create activity' }, { status: 500 });
  }
}
