import { createHash } from 'node:crypto';
import { BlobNotFoundError, head, put } from '@vercel/blob';
import { sql } from '@vercel/postgres';
import { deleteTripBlob, privateBlobToken, readTripBlob, tripBlob } from '../lib/trip-files.ts';

const apply = process.argv.includes('--apply');
if (!process.env.POSTGRES_URL || !process.env.LEGACY_PUBLIC_BLOB_READ_WRITE_TOKEN) {
  console.error('Set POSTGRES_URL and LEGACY_PUBLIC_BLOB_READ_WRITE_TOKEN before migrating.');
  process.exit(1);
}
const privateToken = privateBlobToken();
if (privateToken === process.env.LEGACY_PUBLIC_BLOB_READ_WRITE_TOKEN) {
  console.error('The private and legacy public stores must be different.');
  process.exit(1);
}

const { rows: references } = await sql`
  SELECT DISTINCT public_url AS url, 'photos' AS kind FROM photos WHERE public_url IS NOT NULL
  UNION
  SELECT DISTINCT receipt_url AS url, 'receipts' AS kind FROM expenses WHERE receipt_url IS NOT NULL
`;
const legacy = references.filter(({ url }) => typeof url === 'string' && url.includes('.public.blob.vercel-storage.com/'));
if (legacy.some(({ url, kind }) => tripBlob(url, kind)?.access !== 'public')) {
  console.error('Some URLs do not match the configured public store. No files were changed.');
  process.exit(1);
}
console.log(`${legacy.length} public file references to migrate.`);
if (!apply) {
  console.log('Dry run. Use --apply to move files to the private store and remove the old public copies.');
  process.exit(0);
}

await sql`CREATE TABLE IF NOT EXISTS legacy_trip_blob_cleanup (url TEXT PRIMARY KEY, kind TEXT NOT NULL)`;

for (const { url, kind } of legacy) {
  const oldFile = tripBlob(url, kind);
  const suffix = new URL(url).pathname.match(/\.[a-z0-9]+$/i)?.[0] ?? '';
  const pathname = `${kind}/migration-${createHash('sha256').update(url).digest('hex')}${suffix}`;
  let nextUrl;
  try {
    nextUrl = (await head(pathname, { token: privateToken })).url;
  } catch (error) {
    if (!(error instanceof BlobNotFoundError)) throw error;
    const file = await readTripBlob(oldFile);
    if (!file) throw new Error(`Could not read a public ${kind} blob. Its database reference was preserved.`);
    const copy = await put(pathname, file.stream, {
      access: 'private',
      token: privateToken,
      contentType: file.blob.contentType,
    });
    nextUrl = copy.url;
  }
  if (!tripBlob(nextUrl, kind, false)) throw new Error('The destination is not the configured private store.');

  if (kind === 'photos') {
    await sql`
      WITH changed AS (
        UPDATE photos SET public_url = ${nextUrl}, storage_path = ${pathname}
        WHERE public_url = ${url} RETURNING 1
      )
      INSERT INTO legacy_trip_blob_cleanup (url, kind)
      SELECT ${url}, ${kind} FROM changed LIMIT 1
      ON CONFLICT (url) DO NOTHING
    `;
  } else {
    await sql`
      WITH changed AS (
        UPDATE expenses SET receipt_url = ${nextUrl}
        WHERE receipt_url = ${url} RETURNING 1
      )
      INSERT INTO legacy_trip_blob_cleanup (url, kind)
      SELECT ${url}, ${kind} FROM changed LIMIT 1
      ON CONFLICT (url) DO NOTHING
    `;
  }
}

const { rows: cleanup } = await sql`
  SELECT url, kind FROM legacy_trip_blob_cleanup AS file
  WHERE NOT EXISTS (SELECT 1 FROM photos WHERE public_url = file.url)
    AND NOT EXISTS (SELECT 1 FROM expenses WHERE receipt_url = file.url)
`;
for (const { url, kind } of cleanup) {
  if (!tripBlob(url, kind) || tripBlob(url, kind).access !== 'public') {
    throw new Error('A pending deletion does not match the configured public store.');
  }
  try {
    await deleteTripBlob(url, kind);
  } catch (error) {
    if (!(error instanceof BlobNotFoundError)) throw error;
  }
  await sql`DELETE FROM legacy_trip_blob_cleanup WHERE url = ${url}`;
}
console.log(`Moved ${legacy.length} references and removed ${cleanup.length} public copies.`);
