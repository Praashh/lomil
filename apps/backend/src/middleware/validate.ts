import type { Request, Response, NextFunction } from "express";
import { type z, ZodError, formatZodError } from "@repo/schemas";

type ValidationTarget = "body" | "params" | "query";


export function validate<T extends z.ZodType>(
  schema: T,
  target: ValidationTarget = "body",
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const { message, issues } = formatZodError(result.error);
      res.status(400).json({ error: message, issues });
      return;
    }
    // Store parsed data — req.query is frozen in Express 5, so use res.locals
    if (target === "query") {
      res.locals.validatedQuery = result.data;
    } else if (target === "params") {
      res.locals.validatedParams = result.data;
    } else {
      (req as unknown as Record<string, unknown>)[target] = result.data;
    }
    next();
  };
}
