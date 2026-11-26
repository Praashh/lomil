import type { ConnectionOptions } from "bullmq";

// Returns Redis connection options, supporting both REDIS_URL (Upstash/cloud) and REDIS_HOST/PORT (local)
export function getRedisConnection(): ConnectionOptions {
  const redisUrl = process.env["REDIS_URL"];

  if (redisUrl) {
    const parsed = new URL(redisUrl);
    return {
      host: parsed.hostname,
      port: Number(parsed.port) || 6379,
      username: parsed.username || undefined,
      password: parsed.password || undefined,
      tls: parsed.protocol === "rediss:" ? {} : undefined,
      maxRetriesPerRequest: null,
    };
  }

  const host = process.env["REDIS_HOST"] ?? "localhost";
  const rawPort = process.env["REDIS_PORT"];
  const port = rawPort ? Number(rawPort) : 6379;

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid REDIS_PORT: "${rawPort}"`);
  }

  return { host, port, maxRetriesPerRequest: null };
}
