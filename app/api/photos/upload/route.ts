import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getPhotos } from '@/lib/db';
import { blobAccessFromUrl } from '@/lib/photo-storage';

export async function GET(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;
  try {
    const configured = process.env.BLOB_ACCESS;
    if (configured && configured !== 'public' && configured !== 'private') {
      return NextResponse.json({ error: 'Invalid Blob access configuration.' }, { status: 500 });
    }
    const existing = configured ? [] : await getPhotos(1);
    const access = configured ?? (existing[0] ? blobAccessFromUrl(existing[0].public_url) : null) ?? 'public';
    return NextResponse.json({ access }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not determine upload configuration.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as HandleUploadBody;

    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        // Validate / authenticate here if needed
        return {
          allowedContentTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
          maximumSizeInBytes: 10 * 1024 * 1024, // 10MB
        };
      },
      // No onUploadCompleted — metadata is saved client-side after upload.
      // Including an empty callback causes the SDK to register a webhook URL
      // that Vercel POSTs to, and if that callback fails the upload() promise
      // hangs indefinitely.
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    console.error('Error handling upload:', error);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}
