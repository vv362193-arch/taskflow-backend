import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import * as analyticsService from "../services/analytics";

const router = Router();

// GET /api/analytics?projectId=  (frontend sends projectId as query param)
router.get("/", requireAuth, async (req: Request, res: Response) => {
  const projectId = req.query.projectId as string | undefined;
  const data = await analyticsService.get(req.user!.id, projectId);
  res.json(data);
});

export default router;
