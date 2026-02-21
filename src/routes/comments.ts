import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { createCommentSchema } from "../schemas/comments";
import * as commentsService from "../services/comments";

const router = Router();

function p(val: string | string[] | undefined): string {
  return (Array.isArray(val) ? val[0] : val) ?? "";
}

// GET /api/tasks/:taskId/comments
router.get("/:taskId/comments", requireAuth, async (req: Request, res: Response) => {
  const comments = await commentsService.list(p(req.params.taskId), req.user!.id);
  res.json(comments);
});

// POST /api/tasks/:taskId/comments
router.post(
  "/:taskId/comments",
  requireAuth,
  validate(createCommentSchema),
  async (req: Request, res: Response) => {
    const comment = await commentsService.create(p(req.params.taskId), req.user!.id, req.body);
    res.status(201).json(comment);
  },
);

export default router;
