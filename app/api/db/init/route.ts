import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireSetupToken } from '@/lib/auth';
import { initializeDatabase } from '@/lib/db';

export async function POST(request: NextRequest) {
  const authError = requireAuth(request) ?? requireSetupToken(request);
  if (authError) return authError;

  try {
    await initializeDatabase();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DB init error:', error);
    return NextResponse.json({ error: 'Failed to initialize database' }, { status: 500 });
  }
}
