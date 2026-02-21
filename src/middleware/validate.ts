import { Request, Response, NextFunction } from "express";
import { AnyZodObject, ZodError } from "zod";

/**
 * Validates req.body, req.query, and req.params against a Zod schema.
 * Assigns parsed output back so that Zod defaults and transforms apply.
 */
export function validate(schema: AnyZodObject) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const parsed = schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      req.body = parsed.body ?? req.body;
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        res.status(400).json({
          error: "Validation error",
          details: err.flatten().fieldErrors,
        });
        return;
      }
      next(err);
    }
  };
}
