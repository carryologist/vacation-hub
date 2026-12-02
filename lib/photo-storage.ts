export function blobAccessFromUrl(value: string): 'public' | 'private' | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const match = url.hostname.match(/^[a-z0-9-]+\.(public|private)\.blob\.vercel-storage\.com$/);
    return match ? match[1] as 'public' | 'private' : null;
  } catch { return null; }
}

export function photoFileUrl(id: number): string {
  return `/api/photos/file/?id=${id}`;
}
