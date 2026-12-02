import { NextRequest, NextResponse } from 'next/server';
import { generateActivities, getApiKey } from '@/lib/llm';
import { requireSetupToken } from '@/lib/auth';
import { getConfig } from '@/lib/config';
import { createActivitySuggestion, initializeDatabase } from '@/lib/db';
import { validateGenerateInput } from '@/lib/validate';

export async function POST(request: NextRequest) {
  const setupError = requireSetupToken(request);
  if (setupError) return setupError;

  try {
    if ((await getConfig())?.setupComplete) {
      return NextResponse.json({ error: 'Setup is already complete.' }, { status: 409 });
    }
    const raw = await request.json();

    // Validate the structured fields (provider, destination, dates)
    const result = validateGenerateInput(raw);
    if (!result.valid) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    const { provider, destination, startDate, endDate } = result.data;

    // Use provided key or fall back to stored/env key
    const resolvedKey = raw.apiKey || await getApiKey(provider);
    if (!resolvedKey) {
      return NextResponse.json({ error: 'No API key available' }, { status: 400 });
    }

    const activities = await generateActivities({
      provider,
      apiKey: resolvedKey,
      destination,
      startDate,
      endDate,
    });

    await initializeDatabase();

    // Save to database — deduplicate by title (case-insensitive)
    let saved = 0;
    const seenTitles = new Set<string>();
    for (const activity of activities) {
      const normalizedTitle = activity.title.toLowerCase().trim();
      if (seenTitles.has(normalizedTitle)) continue;
      seenTitles.add(normalizedTitle);
      try {
        await createActivitySuggestion({
          title: activity.title,
          description: activity.description,
          category: activity.category,
          location: activity.location || undefined,
          url: activity.website || undefined,
          suggested_by: 'AI',
          image_url: undefined,
        });
        saved++;
      } catch (err) {
        console.error('Failed to save activity:', activity.title, err);
      }
    }

    return NextResponse.json({ 
      success: true, 
      generated: activities.length,
      saved 
    });
  } catch (error) {
    console.error('Generation error:', error);
    return NextResponse.json({ error: 'Activity generation failed. Please check your API key and try again.' }, { status: 500 });
  }
}
