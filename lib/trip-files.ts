import { get, del } from '@vercel/blob';

export const MAX_TRIP_FILE_BYTES = 10 * 1024 * 1024;
export type TripFileKind = 'photos' | 'receipts';
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

export function privateBlobToken() {
  const token = process.env.PRIVATE_BLOB_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) throw new Error('A private Blob store is required');
  return token;
}

export function tripBlob(value: unknown, kind: TripFileKind, allowLegacy = true) {
  if (typeof value !== 'string' || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) return null;

  const privateToken = process.env.PRIVATE_BLOB_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
  const legacyToken = process.env.LEGACY_PUBLIC_BLOB_READ_WRITE_TOKEN;
  for (const [access, token] of [['private', privateToken], ['public', legacyToken]] as const) {
    if (!token || (access === 'public' && !allowLegacy)) continue;
    const store = /^vercel_blob_rw_([a-z0-9]+)_/i.exec(token)?.[1].toLowerCase();
    if (!store || url.hostname !== `${store}.${access}.blob.vercel-storage.com`) continue;
    if (access === 'private' && !url.pathname.startsWith(`/${kind}/`)) continue;
    return { url: url.href, access, token };
  }
  return null;
}

export async function readTripBlob(file: NonNullable<ReturnType<typeof tripBlob>>) {
  const result = await get(file.url, {
    access: file.access,
    token: file.token,
    abortSignal: AbortSignal.timeout(20_000),
  });
  if (result?.statusCode !== 200) return null;
  if (result.blob.size > MAX_TRIP_FILE_BYTES) {
    await result.stream.cancel();
    return null;
  }
  return result;
}

export async function deleteTripBlob(url: unknown, kind: TripFileKind) {
  const file = tripBlob(url, kind);
  if (file) await del(file.url, { token: file.token });
}
