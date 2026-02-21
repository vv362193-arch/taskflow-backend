import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import * as activitiesService from "../services/activities";

const router = Router();

// GET /api/activities?projectId=&taskId=&type=&limit=
router.get("/", requireAuth, async (req: Request, res: Response) => {
  const { projectId, taskId, type, limit } = req.query;
  const activities = await activitiesService.list(req.user!.id, {
    projectId: projectId as string | undefined,
    taskId: taskId as string | undefined,
    type: type as string | undefined,
    limit: limit ? Number(limit) : undefined,
  });
  res.json(activities);
});

export default router;
