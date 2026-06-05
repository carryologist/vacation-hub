import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextRequest, NextResponse } from 'next/server';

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
