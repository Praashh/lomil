# Lomil - Document Extraction & Review System

A document extraction and human review system. PDFs go in, an LLM extracts structured fields, a reviewer approves or corrects each value via a web UI. When a revised document arrives, already-reviewed values carry over if their evidence hasn't changed.

## Quick Start

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and Docker Compose
- A [Google Gemini API key](https://aistudio.google.com/apikey) (free, no credit card)
- [Supabase](https://supabase.com) project (free tier — used for Postgres and file storage)

### 1. Set environment variables

Create a `.env` file at the repo root:

```env
GEMINI_API_KEY=your-gemini-api-key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_STORAGE_BUCKET=assets
```

### 2. Start everything

```sh
docker compose up
```

This runs migrations, seeds 3 sample documents (v1 only), and starts all services.

### 3. Open the app

- **Frontend:** http://localhost:3000
- **API:** http://localhost:3001

### What to click first

1. Open http://localhost:3000 — you'll see 3 seeded documents (invoice, lease, market report)
2. Documents will show as "Extracting" while the LLM processes them
3. Once extracted, click a document to see its values with evidence quotes
4. Approve or correct each value
5. Upload `fixtures/documents/invoice-001.v2.pdf` as a new version on the invoice — 3 fields carry over, 2 need re-review

### Local development (without Docker)

```sh
bun install
bun run dev        # starts all apps in parallel via Turborepo
bun run db:seed    # seeds the 3 fixture documents
```

Requires local Postgres on port 5432, Redis on port 6379, and env vars set in each app's `.env`.

---


## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Bun 1.2 |
| Monorepo | Turborepo |
| API | Express 5, TypeScript |
| Worker | BullMQ 6 |
| Database | PostgreSQL 17, Prisma 8 |
| Queue | Redis 7, BullMQ |
| Storage | Supabase Storage |
| LLM | Google Gemini (gemini-2.5-flash) |
| Frontend | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui |
| Validation | Zod (shared schemas) |
| PDF Parsing | pdf-parse |

---
