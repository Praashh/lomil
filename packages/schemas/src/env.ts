import { z } from "zod";

export const nodeEnvSchema = z.enum(["development", "production", "test"]);
export const logLevelSchema = z.enum([
  "error",
  "warn",
  "info",
  "http",
  "verbose",
  "debug",
  "silly",
]);

const nonEmptyEnvString = (name: string) =>
  z.string({ error: `${name} is required` }).trim().min(1, `${name} is required`);

const optionalNonEmptyString = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
  z.string().trim().min(1).optional(),
);

export const databaseEnvSchema = z.object({
  DATABASE_URL: nonEmptyEnvString("DATABASE_URL"),
});

export const redisEnvSchema = z
  .object({
    REDIS_URL: z.preprocess(
      (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
      z.url({ error: "REDIS_URL must be a valid URL" }).optional(),
    ),
    REDIS_HOST: optionalNonEmptyString.default("localhost"),
    REDIS_PORT: z.preprocess(
      (val) => {
        if (val === undefined || val === null) return 6379;
        if (typeof val === "string") {
          const trimmed = val.trim();
          return trimmed === "" ? 6379 : Number(trimmed);
        }
        return val;
      },
      z
        .number({ error: "REDIS_PORT must be a valid port number" })
        .int("REDIS_PORT must be an integer")
        .min(1, "REDIS_PORT must be between 1 and 65535")
        .max(65535, "REDIS_PORT must be between 1 and 65535"),
    ),
  })
  .superRefine((data, ctx) => {
    if (
      data.REDIS_URL &&
      !data.REDIS_URL.startsWith("redis://") &&
      !data.REDIS_URL.startsWith("rediss://")
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["REDIS_URL"],
        message: "REDIS_URL must use redis:// or rediss:// protocol",
      });
    }
  });

export const storageEnvSchema = z
  .object({
    SUPABASE_URL: z.url({ error: "SUPABASE_URL must be a valid URL" }),
    SUPABASE_STORAGE_BUCKET: nonEmptyEnvString("SUPABASE_STORAGE_BUCKET"),
    SUPABASE_SECRET_KEY: optionalNonEmptyString,
    SUPABASE_SERVICE_ROLE_KEY: optionalNonEmptyString,
    SUPABASE_PUBLISHABLE_KEY: optionalNonEmptyString,
  })
  .superRefine((data, ctx) => {
    if (
      !data.SUPABASE_SECRET_KEY &&
      !data.SUPABASE_SERVICE_ROLE_KEY &&
      !data.SUPABASE_PUBLISHABLE_KEY
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["SUPABASE_PUBLISHABLE_KEY"],
        message:
          "One of SUPABASE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY, or SUPABASE_PUBLISHABLE_KEY is required",
      });
    }
  });

export const backendEnvSchema = z
  .object({
    NODE_ENV: nodeEnvSchema.default("development"),
    LOG_LEVEL: logLevelSchema.optional(),
    PORT: z.preprocess(
      (val) => {
        if (val === undefined || val === null) return 3001;
        if (typeof val === "string") {
          const trimmed = val.trim();
          return trimmed === "" ? 3001 : Number(trimmed);
        }
        return val;
      },
      z
        .number({ error: "PORT must be a valid port number" })
        .int("PORT must be an integer")
        .min(1, "PORT must be between 1 and 65535")
        .max(65535, "PORT must be between 1 and 65535"),
    ),
  })
  .and(databaseEnvSchema)
  .and(redisEnvSchema)
  .and(storageEnvSchema);

export const workerEnvSchema = z
  .object({
    NODE_ENV: nodeEnvSchema.default("development"),
    LOG_LEVEL: logLevelSchema.optional(),
    GEMINI_API_KEY: nonEmptyEnvString("GEMINI_API_KEY"),
    GEMINI_MODEL: optionalNonEmptyString,
    WORKER_CONCURRENCY: z.preprocess(
      (val) => {
        if (val === undefined || val === null) return 2;
        if (typeof val === "string") {
          const trimmed = val.trim();
          return trimmed === "" ? 2 : Number(trimmed);
        }
        return val;
      },
      z
        .number({ error: "WORKER_CONCURRENCY must be a positive integer" })
        .int("WORKER_CONCURRENCY must be an integer")
        .min(1, "WORKER_CONCURRENCY must be at least 1")
        .max(50, "WORKER_CONCURRENCY must be at most 50"),
    ),
  })
  .and(databaseEnvSchema)
  .and(redisEnvSchema)
  .and(storageEnvSchema);

export type BackendEnv = z.infer<typeof backendEnvSchema>;
export type WorkerEnv = z.infer<typeof workerEnvSchema>;
export type RedisEnv = z.infer<typeof redisEnvSchema>;
export type StorageEnv = z.infer<typeof storageEnvSchema>;

export type ValidationIssue = {
  path: string;
  message: string;
};

/** Formats a ZodError into a concise message and structured issue list. */
export function formatZodError(error: z.ZodError): {
  message: string;
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = error.issues.map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));

  const first = issues[0];
  const message = first
    ? first.path
      ? `${first.path}: ${first.message}`
      : first.message
    : "Validation failed";

  return { message, issues };
}

/** Validates an environment object against a Zod schema, throwing a clear error on failure. */
export function parseEnv<T extends z.ZodType>(
  schema: T,
  env: Record<string, string | undefined> = process.env,
): z.infer<T> {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => {
        const key = issue.path.map(String).join(".") || "env";
        return `  - ${key}: ${issue.message}`;
      })
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return parsed.data;
}
