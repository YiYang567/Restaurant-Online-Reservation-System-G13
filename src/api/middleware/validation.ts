import type { RequestHandler } from "express";
import type { z } from "zod";

export function createValidationMiddleware(schema: z.ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    });

    if (!result.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_FAILED",
          message: "Request validation failed",
          details: result.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
      });
      return;
    }

    next();
  };
}
