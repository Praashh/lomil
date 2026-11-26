import type { Request, Response, NextFunction } from "express";
import { logger } from "../lib/logger";
import { serializeError } from "@repo/logger";

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  logger.error("Unhandled error", { err: serializeError(err) });
  res.status(500).json({ error: err.message });
}
