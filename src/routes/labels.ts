import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { createLabelSchema } from "../schemas/labels";
import * as labelsService from "../services/labels";

const router = Router();

function p(val: string | string[] | undefined): string {
  return (Array.isArray(val) ? val[0] : val) ?? "";
}

// GET /api/labels
router.get("/", requireAuth, async (_req: Request, res: Response) => {
  const labels = await labelsService.list();
  res.json(labels);
});

// POST /api/labels
router.post("/", requireAuth, validate(createLabelSchema), async (req: Request, res: Response) => {
  const label = await labelsService.create(req.body);
  res.status(201).json(label);
});

// DELETE /api/labels/:id
router.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  await labelsService.remove(p(req.params.id));
  res.json({ success: true });
});

export default router;
