# backend

API Server for document uploads, versioned re-uploads, review actions, and extraction progress.

## Endpoints

- `GET /health` — health check
- `/documents` — upload documents, upload new versions, fetch document details & progress
- `/values` — approve or correct extracted values

## Scripts

```bash
bun run dev          # start with bun --watch
bun run start        # start server
bun run check-types  # type-check with tsc
```
