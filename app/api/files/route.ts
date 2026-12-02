import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { PHOTO_TYPES, RECEIPT_TYPES, readTripBlob, tripBlob } from '@/lib/trip-files';

export async function GET(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;

  const kind = request.nextUrl.searchParams.get('kind');
  if (kind !== 'photos' && kind !== 'receipts') {
    return NextResponse.json({ error: 'Invalid file type' }, { status: 400 });
  }

  try {
    const file = tripBlob(request.nextUrl.searchParams.get('source'), kind);
    const result = file && await readTripBlob(file);
    if (!result) return NextResponse.json({ error: 'File not found' }, { status: 404 });
    const types = kind === 'photos' ? PHOTO_TYPES : RECEIPT_TYPES;
    if (!types.includes(result.blob.contentType)) {
      await result.stream.cancel();
      return NextResponse.json({ error: 'Unsupported file type' }, { status: 415 });
    }

    return new Response(result.stream, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Type': result.blob.contentType,
        'Content-Length': String(result.blob.size),
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Failed to read trip file:', error instanceof Error ? error.name : 'Unknown error');
    return NextResponse.json({ error: 'Could not open file' }, { status: 502 });
  }
}
