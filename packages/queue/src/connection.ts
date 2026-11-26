import type { ConnectionOptions } from "bullmq";

// Returns the Redis connection options resolved from environment variables at call time
export function getRedisConnection(): ConnectionOptions {
  const host = process.env["REDIS_HOST"] ?? "localhost";
  const rawPort = process.env["REDIS_PORT"];
  const port = rawPort ? Number(rawPort) : 6379;

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid REDIS_PORT: "${rawPort}"`);
  }

  return { host, port };
}
