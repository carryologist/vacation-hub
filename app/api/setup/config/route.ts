import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@vercel/postgres';
import bcrypt from 'bcryptjs';
import { completeSetup, getConfig, updateHeroImage } from '@/lib/config';
import { initializeDatabase } from '@/lib/db';
import { encrypt } from '@/lib/crypto';
import { requireAuth, requireSetupToken, getRequiredSecret } from '@/lib/auth';
import { validTimeZone, validTripDate } from '@/lib/trip-time';

const noStore = { 'Cache-Control': 'private, no-store' };

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (!value) return true;
  return URL.canParse(value) && ['https:', 'http:'].includes(new URL(value).protocol);
}

export async function GET(request: NextRequest) {
  try {
    const config = await getConfig();
    if (!config) return NextResponse.json({ setupComplete: false }, { headers: noStore });

    const { passwordHash, llmApiKeyEncrypted, ...safe } = config;
    if (!requireAuth(request)) {
      return NextResponse.json({
        ...safe,
        hasPassword: !!passwordHash,
        hasLlmKey: !!llmApiKeyEncrypted,
      }, { headers: noStore });
    }

    return NextResponse.json({
      setupComplete: config.setupComplete ?? false,
      hasPassword: !!passwordHash,
      tripName: config.tripName,
    }, { headers: noStore });
  } catch (error) {
    console.error('Error fetching config:', error);
    return NextResponse.json({ error: 'Failed to fetch config' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const config = await getConfig();

    if (config?.setupComplete) {
      const authError = requireAuth(request);
      if (authError) return authError;

      const data = await request.json();
      if (!data || Object.keys(data).length !== 1 || !isHttpUrl(data.heroImageUrl)) {
        return NextResponse.json({ error: 'Only a valid hero image URL can be updated here.' }, { status: 400 });
      }
      if (!(await updateHeroImage(data.heroImageUrl))) {
        return NextResponse.json({ error: 'Configuration changed. Try again.' }, { status: 409 });
      }
      return NextResponse.json({ success: true });
    }

    const setupError = requireSetupToken(request);
    if (setupError) return setupError;
    getRequiredSecret();
    const data = await request.json();
    if (
      !data || data.setupComplete !== true ||
      typeof data.tripName !== 'string' || !data.tripName.trim() ||
      typeof data.destination !== 'string' || !data.destination.trim() ||
      !validTripDate(data.startDate) || !validTripDate(data.endDate) || data.startDate > data.endDate ||
      !validTimeZone(data.timezone) || !/^#[0-9a-f]{6}$/i.test(data.brandColor) ||
      !isHttpUrl(data.heroImageUrl) || !Array.isArray(data.lodgings) ||
      typeof data.password !== 'string' || data.password.length < 4 ||
      Buffer.byteLength(data.password) > 72
    ) {
      return NextResponse.json({ error: 'Check the trip details, timezone, and password (4–72 bytes).' }, { status: 400 });
    }
    if (data.llmProvider && !['openai', 'anthropic', 'gemini'].includes(data.llmProvider)) {
      return NextResponse.json({ error: 'Invalid AI provider.' }, { status: 400 });
    }

    await initializeDatabase();
    const saved = await completeSetup({
      tripName: data.tripName.trim(),
      destination: data.destination.trim(),
      tagline: typeof data.tagline === 'string' ? data.tagline : '',
      startDate: data.startDate,
      endDate: data.endDate,
      timezone: data.timezone,
      brandColor: data.brandColor,
      heroImageUrl: data.heroImageUrl,
      lodgings: data.lodgings,
      passwordHash: await bcrypt.hash(data.password, 10),
      llmProvider: data.llmProvider || undefined,
      llmApiKeyEncrypted: typeof data.llmApiKey === 'string' && data.llmApiKey ? encrypt(data.llmApiKey) : undefined,
      setupComplete: true,
    });
    if (!saved) return NextResponse.json({ error: 'Setup was already completed.' }, { status: 409 });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error saving config:', error);
    return NextResponse.json({ error: 'Failed to save config or initialize the database' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authError = requireAuth(request) ?? requireSetupToken(request);
  if (authError) return authError;

  try {
    await sql`
      WITH events AS (DELETE FROM itinerary_events),
           activities AS (DELETE FROM activity_suggestions),
           notes AS (DELETE FROM travel_notes),
           images AS (DELETE FROM photos),
           costs AS (DELETE FROM expenses)
      DELETE FROM vacation_config WHERE key = 'main'
    `;
    const response = NextResponse.json({ success: true });
    response.cookies.set('vacation-hub-setup-done', '', { maxAge: 0, path: '/' });
    response.cookies.set('vacation-hub-auth', '', { maxAge: 0, path: '/' });
    return response;
  } catch (error) {
    console.error('Error resetting:', error);
    return NextResponse.json({ error: 'Failed to reset' }, { status: 500 });
  }
}
