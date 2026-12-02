export function tripFileLink(kind: 'photos' | 'receipts', source: string) {
  return `/api/files/?${new URLSearchParams({ kind, source })}`;
}
