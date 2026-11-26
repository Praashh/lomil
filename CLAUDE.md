# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview - Document Extraction & Review System

A document extraction + human review system for Lomi Labs. PDFs go in, an LLM extracts structured fields, a human reviewer approves or corrects each value via a web UI. When a revised document arrives, already-reviewed values carry over if their evidence hasn't changed.

## Monorepo Structure

Turborepo monorepo using **Bun** as package manager and **Node.js >= 24**.

```
apps/
  backend/       Express 5 API server (port 3001)
  frontend/      Next.js 16 app (port 3000)
packages/
  db/            Prisma ORM 8 (RC) + PostgreSQL
  queue/         BullMQ extraction queue
  storage/       Supabase storage helper
tooling/
  eslint-config/ Shared ESLint flat configs (base, next-js, react-internal)
  typescript-config/ Shared tsconfig bases (base, nextjs, react-library)
```

## Common Commands

```bash
# Install dependencies (from root)
bun install

# Development - all workspaces
turbo dev

# Development - single workspace
turbo dev --filter=frontend
turbo dev --filter=backend

# Build all
turbo build

# Lint all
turbo lint

# Type check all
turbo check-types

# Format
bun run format    # prettier for ts, tsx, md
```

### Database (packages/db)

Prisma 8 uses a new contract-based system (not the traditional `prisma generate` flow).

```bash
# From packages/db/:
bun run contract:emit     # Regenerate contract.json + contract.d.ts from schema
bun run db:migrate        # Run migrations
bun run db:deploy         # Deploy migrations without advancing ref
bun run db:verify         # Verify database connection
bun run migration:plan    # Plan a migration
bun run migration:status  # Check migration status
```

Schema file: `packages/db/contract.prisma`
Config file: `packages/db/prisma.config.ts`
Database URL: `DATABASE_URL` env var in `packages/db/.env` (PostgreSQL)

### Backend (apps/backend)

```bash
# Dev server (uses bun directly, no build step)
bun run --filter=backend dev    # or cd apps/backend && bun run dev
```

### Frontend (apps/frontend)

```bash
# Dev server on port 3000
turbo dev --filter=frontend

# Add shadcn components
cd apps/frontend && bunx shadcn@latest add <component>
```

## Architecture Details

### Prisma 8 Contract System
Unlike older Prisma versions, Prisma 8 uses `@prisma/orm-postgres` directly (not `@prisma/client`). The DB client is created via `contractFromJson` loading a generated `contract.json`. After schema changes in `contract.prisma`, run `contract:emit` to regenerate types. See `packages/db/prisma-8.md` for the full guide.

### Frontend Component System
- **Base UI**: `@base-ui/react` for unstyled accessible primitives
- **shadcn/ui**: Component scaffolding (config in `apps/frontend/components.json`, style: `base-nova`)
- **Tailwind CSS 4** with PostCSS plugin (`@tailwindcss/postcss`)
- **Class Variance Authority** for component variants
- Path alias: `@/*` maps to `apps/frontend/` root
- UI package exports: `@repo/ui/<component>` maps to `packages/ui/src/<component>.tsx`

### Shared Configs
- ESLint uses flat config format (ESLint 10). Configs imported from `@repo/eslint-config`.
- TypeScript strict mode enabled everywhere with `noUncheckedIndexedAccess`.

---

## What We're Building

### 1. Monorepo (Turborepo + pnpm)
- `turbo.json` with real `build`, `test`, `lint` pipelines
- `docker compose up` starts everything (Postgres, Redis, API, Web)
- Seed the 3 documents (v1 only) on startup
- How packages are split and where boundaries are drawn matters

### 2. API (Node.js + TypeScript)

| Endpoint | Purpose |
|---|---|
| `POST /documents` | Upload a PDF (instant response, extraction queued) |
| `POST /documents/:id/versions` | Upload revised PDF for existing doc |
| `GET /documents/:id` | Doc metadata + status + extracted values |
| `POST /values/:id/review` | Approve or correct a value |
| `GET /documents/:id/progress` | Counts: pending/approved/corrected/carried-over |

- Express, Nest, or Fastify — pick one
- **Postgres is the system of record** for documents, values, and reviews
- **Redis-backed job queue** (BullMQ) for extraction work
- Redis coordinates work; anything that must survive lives in Postgres

### 3. Extraction Worker (BullMQ + LLM)
- PDF parsing (pdf-parse or similar) to extract text
- Send text + field definitions to LLM with structured output
- **Each value must include a verbatim quote** from the PDF as evidence
- **Hallucination defense**: validate the quote actually appears in the parsed text; if not, store as a **gap** (`value: null` + reason)
- A field the LLM can't find is a **gap with a reason**, never a guess
- Store prompt + raw LLM response for debugging
- Store parsed text per version (evidence validation and review UI for version N must work against version N's text)

#### Required Behaviors
- **Uploading must feel instant.** `POST /documents` responds immediately; extraction is async
- **Restart-safe.** `docker compose restart` mid-extraction: document completes or is visibly retryable, never stuck
- **Idempotent.** Extracting same document version twice must not duplicate values
- **Failure is a state.** LLM/parsing errors leave document visibly `failed` and retryable
- **Redis FLUSHALL-safe.** After FLUSHALL + restart: no data lost, mid-extraction docs end up completed or retryable

### 4. Re-extraction + Review Carry-over
When a new version of a document is uploaded and extracted:
- A value whose **evidence is unchanged** between versions keeps its review and is marked **carried over**
- A value whose evidence **changed** goes back to **pending**, with previous version's value and review shown beside it
- Nothing from old version is deleted — earlier versions and reviews remain queryable
- A new version arriving while previous is still extracting: decide what happens (reject, queue, or supersede) and document it

The revised invoice in fixtures changes two fields:
- `due_date`: evidence changes
- `total_amount`: evidence changes
- `invoice_number`, `issue_date`, `vendor_name`: evidence unchanged, reviews carry over

### 5. Review UI (React — Next.js or Vite)
- Document list with extraction status, current version, and review progress
- Document detail: each extracted value shown beside its source quote
- Approve / correct actions per value (corrections need a value and optionally a note)
- Gaps visible with their reasons, never hidden
- After re-extraction: carried-over values distinguishable from newly pending ones, changed values showing previous value and review
- Reviewer should understand what needs attention within 5 seconds

### 6. Tests
Test what's most likely to break.

### 7. README
Short, written for an engineer joining the project:
- How to run it and what to click first
- How the monorepo is laid out and why
- Schema and why — especially how versions, values, and reviews relate
- How extraction is coordinated: what lives in Redis vs Postgres, consistency on failure
- Open decisions, what was chosen, and why
- What was cut for time, and what comes next
- What changes at 10,000 documents

---

## Fixtures

- `fixtures/documents/` — 4 PDFs: invoice v1, invoice v2, lease excerpt, market report excerpt
- `fixtures/documents.json` — manifest with doc ids, types, titles, versions
- `fixtures/expected-fields.json` — fields to extract per document type (invoice: 5 fields, lease: 5 fields, market_report: 6 fields)

Seed only version 1 of each document. Invoice v2 is used to exercise re-extraction.

---

## Stress Tests They Will Run
1. `docker compose restart` mid-extraction
2. `redis-cli FLUSHALL` then restart the stack
3. Upload invoice v2 — verify only 2 fields need re-review
4. Upload same version twice — verify no duplicates
5. Trigger extraction failure — verify `failed` state + retryability

---

## Key Principles
- Postgres is truth, Redis is ephemeral coordination
- Every design choice is evaluated — be deliberate
- Smaller done well beats everything half-done
- Own every line — be ready to defend decisions in interview
