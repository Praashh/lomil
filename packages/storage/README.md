# @repo/storage

Supabase Storage helper package for storing and retrieving uploaded PDFs.

## Exports

- `getStorageClient` / `getStorageBucket` — Supabase client and configured bucket helper
- `buildDocumentStoragePath` — builds versioned storage paths for document PDFs
- `uploadFile` / `downloadFile` / `getPublicUrl` — file upload, download, and URL helpers

## Scripts

```bash
bun run check-types
```
