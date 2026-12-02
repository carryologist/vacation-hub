import { NextRequest, NextResponse } from 'next/server';
import { get } from '@vercel/blob';
import { requireAuth } from '@/lib/auth';
import { getPhotoById } from '@/lib/db';
import { blobAccessFromUrl } from '@/lib/photo-storage';

export const dynamic = 'force-dynamic';

// Serve both public and private uploads through the trip's authenticated session.
// Resolve a saved record, never an arbitrary client-supplied storage URL.
export async function GET(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  const id = Number(request.nextUrl.searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: 'Valid photo ID required.' }, { status: 400 });
  try {
    const photo = await getPhotoById(id);
    if (!photo) return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });
    const access = blobAccessFromUrl(photo.public_url);
    if (!access) return NextResponse.json({ error: 'Invalid photo storage URL.' }, { status: 400 });
    const result = await get(photo.public_url, { access });
    if (!result) return NextResponse.json({ error: 'Photo file not found.' }, { status: 404 });
    if (result.statusCode !== 200) return NextResponse.json({ error: 'Photo file unavailable.' }, { status: 502 });
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(result.blob.contentType.split(';')[0])) {
      return NextResponse.json({ error: 'Unsupported photo content type.' }, { status: 415 });
    }
    return new Response(result.stream, {
      headers: {
        'Content-Type': result.blob.contentType,
        'Content-Length': String(result.blob.size),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Could not load photo file.' }, { status: 502 });
  }
}
