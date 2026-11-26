import {
  Queue,
  Worker,
  type Job,
  type Processor,
  type WorkerOptions,
} from "bullmq";
import { getRedisConnection } from "./connection";
import type { ExtractionJobData } from "@repo/schemas";

export const EXTRACTION_QUEUE_NAME = "extraction";

let extractionQueueInstance: Queue<ExtractionJobData> | undefined;

// Returns the lazily initialized BullMQ queue for document extraction jobs. 
export function getExtractionQueue(): Queue<ExtractionJobData> {
  if (!extractionQueueInstance) {
    extractionQueueInstance = new Queue<ExtractionJobData>(
      EXTRACTION_QUEUE_NAME,
      {
        connection: getRedisConnection(),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 5000 },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      },
    );
  }
  return extractionQueueInstance;
}

// Enqueues an idempotent extraction job for a document version. 
export async function enqueueExtraction(versionId: string): Promise<void> {
  await getExtractionQueue().add(
    "extract",
    { versionId },
    {
      jobId: `extract-${versionId}`,
    },
  );
}

// Creates a BullMQ worker bound to the extraction queue and shared Redis connection. 
export function createExtractionWorker(
  processor: Processor<ExtractionJobData, void, string>,
  options?: Omit<WorkerOptions, "connection">,
): Worker<ExtractionJobData, void, string> {
  return new Worker<ExtractionJobData, void, string>(
    EXTRACTION_QUEUE_NAME,
    processor,
    {
      connection: getRedisConnection(),
      ...options,
    },
  );
}

export type { ExtractionJobData, Job, Worker, WorkerOptions };
