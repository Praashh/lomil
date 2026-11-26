import "dotenv/config";
import { createExtractionWorker, enqueueExtraction } from "@repo/queue";
import { db } from "@repo/db";
import { processExtraction } from "./lib/extract";

const DocumentVersion = db.orm.public.DocumentVersion;

// Recovery: re-queue any versions stuck in QUEUED or EXTRACTING (crash recovery, Redis FLUSHALL)
async function recoverStuckJobs() {
  const stuck = await DocumentVersion
    .where((v) => v.status.in(["QUEUED", "EXTRACTING"]))
    .all();

  if (stuck.length === 0) {
    console.log("No stuck jobs to recover.");
    return;
  }

  console.log(`Recovering ${stuck.length} stuck job(s)...`);

  // Reset EXTRACTING back to QUEUED before re-enqueuing
  for (const version of stuck) {
    if (version.status === "EXTRACTING") {
      await DocumentVersion.where({ id: version.id }).update({ status: "QUEUED" });
    }
    await enqueueExtraction(version.id);
    console.log(`Re-queued version ${version.id} (was ${version.status})`);
  }
}

// Run recovery before starting the worker
await recoverStuckJobs();

const worker = createExtractionWorker(
  async (job) => {
    console.log(`Processing extraction job ${job.id} for version ${job.data.versionId}`);
    await processExtraction(job.data);
    console.log(`Completed extraction job ${job.id}`);
  },
  {
    concurrency: 2,
  },
);

worker.on("failed", (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});

worker.on("error", (err) => {
  console.error("Worker error:", err);
});

console.log("Extraction worker started, waiting for jobs...");
