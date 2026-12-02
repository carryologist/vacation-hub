import { NextRequest, NextResponse } from 'next/server';
import { extractText } from 'unpdf';
import { requireAuth } from '@/lib/auth';
import { getConfig } from '@/lib/config';
import { getApiKey, parseReceipt } from '@/lib/llm';
import { readTripBlob, tripBlob } from '@/lib/trip-files';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;

  try {
    const { receiptUrl } = await request.json();
    const file = tripBlob(receiptUrl, 'receipts');
    if (!file) return NextResponse.json({ error: 'Choose a receipt uploaded to this trip' }, { status: 400 });

    const config = await getConfig();
    const provider = config?.llmProvider;
    if (provider !== 'openai' && provider !== 'anthropic' && provider !== 'gemini') {
      return NextResponse.json({ error: 'No AI provider configured' }, { status: 400 });
    }
    const apiKey = await getApiKey(provider);
    if (!apiKey) return NextResponse.json({ error: 'No API key found for the configured AI provider' }, { status: 400 });

    const result = await readTripBlob(file);
    if (!result) return NextResponse.json({ error: 'Receipt is missing or too large' }, { status: 404 });

    const { contentType } = result.blob;
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
      await result.stream.cancel();
      return NextResponse.json({ error: 'Scan a PDF, JPEG, PNG, or WebP receipt' }, { status: 415 });
    }

    const bytes = await new Response(result.stream).arrayBuffer();
    if (contentType === 'application/pdf') {
      const { text } = await extractText(new Uint8Array(bytes), { mergePages: true });
      if (!text.trim()) {
        return NextResponse.json({ error: 'Could not extract text from PDF receipt' }, { status: 400 });
      }
      return NextResponse.json(await parseReceipt({ provider, apiKey, text: text.slice(0, 5000) }));
    }

    return NextResponse.json(await parseReceipt({
      provider,
      apiKey,
      imageBase64: Buffer.from(bytes).toString('base64'),
      mimeType: contentType,
    }));
  } catch (error) {
    console.error('Receipt parse error:', error instanceof Error ? error.name : 'Unknown error');
    return NextResponse.json({ error: 'Failed to parse receipt' }, { status: 500 });
  }
}
