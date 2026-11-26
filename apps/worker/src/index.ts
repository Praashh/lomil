import "dotenv/config";
import { createExtractionWorker, enqueueExtraction } from "@repo/queue";
import { db } from "@repo/db";
import { processExtraction } from "./lib/extract";
import { logger } from "./lib/logger";
import { env } from "./lib/env";

const DocumentVersion = db.orm.public.DocumentVersion;

// Recovery: re-queue any versions stuck in QUEUED or EXTRACTING (crash recovery, Redis FLUSHALL)
async function recoverStuckJobs() {
  const stuck = await DocumentVersion
    .where((v) => v.status.in(["QUEUED", "EXTRACTING"]))
    .all();

  if (stuck.length === 0) {
    logger.info("No stuck jobs to recover.");
    return;
  }

  logger.info(`Recovering ${stuck.length} stuck job(s)...`);

  // Reset EXTRACTING back to QUEUED before re-enqueuing
  for (const version of stuck) {
    if (version.status === "EXTRACTING") {
      await DocumentVersion.where({ id: version.id }).update({ status: "QUEUED" });
    }
    await enqueueExtraction(version.id);
    logger.info("Re-queued stuck version", { versionId: version.id, previousStatus: version.status });
  }
}

// Run recovery before starting the worker
await recoverStuckJobs();

const worker = createExtractionWorker(
  async (job) => {
    logger.info("Processing extraction job", { jobId: job.id, versionId: job.data.versionId });
    await processExtraction(job.data);
    logger.info("Completed extraction job", { jobId: job.id, versionId: job.data.versionId });
  },
  {
    concurrency: env.WORKER_CONCURRENCY,
  },
);

worker.on("failed", (job, err) => {
  logger.error("Job failed", { jobId: job?.id, error: err.message });
});

worker.on("error", (err) => {
  logger.error("Worker error", { error: err.message });
});

logger.info("Extraction worker started", { concurrency: env.WORKER_CONCURRENCY });
