import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getConfig, saveConfig } from '@/lib/config';
import { validateLodgings } from '@/lib/lodgings';

export async function GET(request: NextRequest) {
  const error = requireAuth(request);
  if (error) return error;
  const config = await getConfig();
  if (!config) return NextResponse.json({ error: 'Trip configuration unavailable.' }, { status: 503 });
  return NextResponse.json({ lodgings: config.lodgings ?? [] });
}

export async function PUT(request: NextRequest) {
  const error = requireAuth(request);
  if (error) return error;
  let lodgings;
  try {
    lodgings = validateLodgings((await request.json()).lodgings);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid lodging details.' }, { status: 400 });
  }
  try {
    if (!await getConfig()) return NextResponse.json({ error: 'Trip configuration unavailable.' }, { status: 503 });
    await saveConfig({ lodgings });
    return NextResponse.json({ lodgings });
  } catch {
    return NextResponse.json({ error: 'Could not save lodging details.' }, { status: 500 });
  }
}
