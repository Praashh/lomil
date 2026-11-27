# @repo/queue

Shared BullMQ extraction queue and Redis connection helpers.

## Exports

- `getRedisConnection` — Redis connection config/client helper
- `EXTRACTION_QUEUE_NAME` — queue name constant
- `getExtractionQueue` — returns the BullMQ queue instance
- `enqueueExtraction` — enqueues a document version extraction job
- `createExtractionWorker` — creates a BullMQ worker for extraction jobs

## Scripts

```bash
bun run check-types
```
