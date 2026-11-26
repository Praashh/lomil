import "dotenv/config";
import { createExtractionWorker } from "@repo/queue";
import { processExtraction } from "./lib/extract";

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
