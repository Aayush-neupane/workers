import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

/** Validate req.body with Zod; 400 with field errors on failure. */
export function validate(schema: z.ZodTypeAny) {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid request",
        details: parsed.error.flatten().fieldErrors,
      });
    }
    req.body = parsed.data;
    next();
  };
}

/** Validate req.params with Zod; 400 on malformed ids (never 500). */
export function validateParams(schema: z.ZodTypeAny) {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid request",
        details: parsed.error.flatten().fieldErrors,
      });
    }
    req.params = parsed.data as typeof req.params;
    next();
  };
}

/** Validate req.query with Zod; 400 on malformed filters. */
export function validateQuery(schema: z.ZodTypeAny) {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid request",
        details: parsed.error.flatten().fieldErrors,
      });
    }
    (req as { validatedQuery?: unknown }).validatedQuery = parsed.data;
    next();
  };
}
