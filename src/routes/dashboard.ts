import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import * as dashboardService from "../services/dashboard";

const router = Router();

// GET /api/dashboard/stats
router.get("/stats", requireAuth, async (req: Request, res: Response) => {
  const stats = await dashboardService.getStats(req.user!.id);
  res.json(stats);
});

// GET /api/dashboard/overdue
router.get("/overdue", requireAuth, async (req: Request, res: Response) => {
  const tasks = await dashboardService.getOverdueTasks(req.user!.id);
  res.json(tasks);
});

// GET /api/dashboard/calendar?month=2026-02
router.get("/calendar", requireAuth, async (req: Request, res: Response) => {
  const month = (req.query.month as string) || new Date().toISOString().slice(0, 7);
  const data = await dashboardService.getCalendarTasks(req.user!.id, month);
  res.json(data);
});

export default router;
