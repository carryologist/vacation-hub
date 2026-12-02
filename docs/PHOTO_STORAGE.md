# Photo storage and gallery access

Photo metadata is saved in Postgres; image bytes live in Vercel Blob. The historical
`public_url` column can contain a public **or private** Blob URL. A saved metadata
record does not make a private image publicly accessible.

The gallery and downloads use `GET /api/photos/file/?id=<photo-id>`. This route
requires the trip session, looks up the saved photo, validates its Blob hostname,
and streams the bytes using the server's existing `BLOB_READ_WRITE_TOKEN` binding.
The token is never sent to the browser. File responses are private and not cached.
No storage migration, ACL change, re-upload, or database schema change is needed
for existing photos.

Uploads request access mode from authenticated `GET /api/photos/upload/`. The
server uses optional `BLOB_ACCESS=public|private`, otherwise infers the mode from
an existing photo in the configured store, falling back to `public` for backwards
compatibility. A new, empty private store needs `BLOB_ACCESS=private` in Vercel's
server environment. This app assumes one Blob store per deployment.

Keep the database and Blob bindings connected to the same Vercel project. Never
put the read/write token in a NEXT_PUBLIC variable. Failed gallery-list requests
show an error and retry control instead of an empty-gallery message.

Run `node --test tests/*.test.cjs` and `pnpm build` for regression checks. Streaming
tests use mocked storage; verify actual stored image requests after deploying.
