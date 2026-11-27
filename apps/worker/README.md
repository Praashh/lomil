# worker

BullMQ background worker that parses PDFs, runs LLM field extraction with verbatim quote validation, and writes results to Postgres.

On startup, `recoverStuckJobs` re-queues any `DocumentVersion` records left in `QUEUED` or `EXTRACTING` state.

## Scripts

```bash
bun run dev          # start with bun --watch
bun run start        # start worker
bun run check-types  # type-check with tsc
```
