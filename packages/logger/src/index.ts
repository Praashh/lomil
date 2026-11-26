import winston, { type Logger } from "winston";

export const LOG_LEVELS = [
  "error",
  "warn",
  "info",
  "http",
  "verbose",
  "debug",
  "silly",
] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

export type CreateLoggerOptions = {
  level?: LogLevel;
  silent?: boolean;
  json?: boolean;
  transports?: winston.transport[];
};

export type SerializedError = {
  name: string;
  message: string;
  stack?: string;
  status?: number;
  code?: string;
};

/** Converts an unknown error value into a plain, loggable object. */
export function serializeError(err: unknown): SerializedError | { value: string } {
  if (!(err instanceof Error)) {
    return { value: String(err) };
  }

  const serialized: SerializedError = {
    name: err.name,
    message: err.message,
  };

  if (err.stack) {
    serialized.stack = err.stack;
  }

  const extra = err as unknown as Record<string, unknown>;
  if (typeof extra["status"] === "number") {
    serialized.status = extra["status"];
  }
  if (typeof extra["code"] === "string") {
    serialized.code = extra["code"];
  }

  return serialized;
}

export function resolveLogLevel(raw?: string): LogLevel {
  if (!raw) return "info";
  const normalized = raw.trim().toLowerCase();
  if ((LOG_LEVELS as readonly string[]).includes(normalized)) {
    return normalized as LogLevel;
  }
  return "info";
}

const normalizeErrorMetadata = winston.format((info) => {
  if (info["err"] instanceof Error) {
    info["err"] = serializeError(info["err"]);
  }
  if (info["error"] instanceof Error) {
    info["error"] = serializeError(info["error"]);
  }
  return info;
});

const devConsoleFormat = winston.format.combine(
  winston.format.colorize({ level: true }),
  winston.format.printf((info) => {
    const { timestamp, level, message, service, stack, ...meta } = info;
    const serviceLabel = typeof service === "string" && service.length > 0 ? ` [${service}]` : "";
    const metaKeys = Object.keys(meta);
    const metaSuffix = metaKeys.length > 0 ? ` ${JSON.stringify(meta)}` : "";
    const stackSuffix = typeof stack === "string" ? `\n${stack}` : "";
    return `${String(timestamp)}${serviceLabel} ${level}: ${String(message)}${metaSuffix}${stackSuffix}`;
  }),
);

/**
 * Creates a structured Winston logger scoped to a service name.
 * Uses JSON output in production (or when LOG_FORMAT=json) and readable
 * colorized output in local development.
 */
export function createLogger(service: string, options?: CreateLoggerOptions): Logger {
  const useJson =
    options?.json ??
    (process.env["NODE_ENV"] === "production" ||
      process.env["LOG_FORMAT"]?.toLowerCase() === "json");

  const level = options?.level ?? resolveLogLevel(process.env["LOG_LEVEL"]);
  const silent =
    options?.silent ??
    (process.env["NODE_ENV"] === "test" &&
      !process.env["LOG_LEVEL"] &&
      !options?.transports);

  const baseFormat = winston.format.combine(
    winston.format.timestamp({ format: "YYYY-MM-DDTHH:mm:ss.SSSZ" }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    normalizeErrorMetadata(),
  );

  return winston.createLogger({
    level,
    silent,
    defaultMeta: { service },
    format: useJson
      ? winston.format.combine(baseFormat, winston.format.json())
      : winston.format.combine(baseFormat, devConsoleFormat),
    transports: options?.transports ?? [
      new winston.transports.Console({
        stderrLevels: ["error"],
      }),
    ],
  });
}

export type { Logger };
export { winston };
