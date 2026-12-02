import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { RECEIPT_TYPES, MAX_TRIP_FILE_BYTES, privateBlobToken } from '@/lib/trip-files';

export async function POST(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;

  try {
    const body = await request.json() as HandleUploadBody;
    const result = await handleUpload({
      body,
      request,
      token: privateBlobToken(),
      onBeforeGenerateToken: async (pathname) => {
        if (!/^receipts\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/.test(pathname)) {
          throw new Error('Invalid file path');
        }
        return {
          allowedContentTypes: RECEIPT_TYPES,
          maximumSizeInBytes: MAX_TRIP_FILE_BYTES,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Upload failed:', error instanceof Error ? error.name : 'Unknown error');
    return NextResponse.json({ error: 'Upload failed. Check that a private Blob store is configured.' }, { status: 400 });
  }
}
