import { cache } from 'react';
import { sql } from '@vercel/postgres';

export interface Lodging {
  name: string;
  type: 'hotel' | 'airbnb' | 'vrbo' | 'house' | 'resort' | 'hostel' | 'other';
  description: string;
  address: string;
  imageUrls: string[];
  highlights: string[];
  bookingUrl?: string;
  checkIn?: string;
  checkOut?: string;
  checkInTime?: string;
  checkOutTime?: string;
}

export interface VacationConfig {
  tripName: string;
  destination: string;
  tagline: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  timezone?: string;
  brandColor: string;
  heroImageUrl: string;
  lodgings: Lodging[];
  passwordHash?: string;
  llmApiKeyEncrypted?: string;
  llmProvider?: string;
  setupComplete: boolean;
}

const CONFIG_KEY = 'main';

export async function initConfigTable(): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS vacation_config (
      key TEXT PRIMARY KEY DEFAULT 'main',
      data JSONB NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    )
  `;
}

export const getConfig = cache(async (): Promise<VacationConfig | null> => {
  if (!process.env.POSTGRES_URL) return null;
  try {
    const { rows } = await sql`SELECT data FROM vacation_config WHERE key = ${CONFIG_KEY}`;
    return rows[0]?.data ?? null;
  } catch (error) {
    if ((error as { code?: string }).code === '42P01') return null;
    throw error;
  }
});

export async function completeSetup(config: VacationConfig): Promise<boolean> {
  const { rowCount } = await sql`
    INSERT INTO vacation_config (key, data, updated_at)
    VALUES (${CONFIG_KEY}, ${JSON.stringify(config)}::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
    WHERE vacation_config.data->>'setupComplete' IS DISTINCT FROM 'true'
  `;
  return rowCount === 1;
}

export async function updateHeroImage(heroImageUrl: string): Promise<boolean> {
  const { rowCount } = await sql`
    UPDATE vacation_config
    SET data = jsonb_set(data, '{heroImageUrl}', to_jsonb(${heroImageUrl}::text)), updated_at = NOW()
    WHERE key = ${CONFIG_KEY} AND data->>'setupComplete' = 'true'
  `;
  return rowCount === 1;
}
