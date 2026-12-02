import { NextRequest, NextResponse } from 'next/server';
import { getRequiredSecret, requireAuth } from '@/lib/auth';
import { createCalendarToken } from '@/lib/calendar-token';
import { getConfig } from '@/lib/config';

export async function GET(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;

  try {
    const config = await getConfig();
    if (!config?.setupComplete || !config.passwordHash) {
      return NextResponse.json({ error: 'Calendar is not configured' }, { status: 404 });
    }
    const key = process.env.VACATION_HUB_CALENDAR_KEY || getRequiredSecret();
    return NextResponse.json({ token: createCalendarToken(key, config.passwordHash) }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('Error generating calendar token:', error);
    return NextResponse.json({ error: 'Failed to generate token' }, { status: 500 });
  }
}
