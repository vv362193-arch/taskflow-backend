import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import * as notificationsService from "../services/notifications";

const router = Router();

function p(val: string | string[] | undefined): string {
  return (Array.isArray(val) ? val[0] : val) ?? "";
}

// GET /api/notifications?unreadOnly=true
router.get("/", requireAuth, async (req: Request, res: Response) => {
  const unreadOnly = req.query.unreadOnly === "true";
  const notifications = await notificationsService.list(req.user!.id, unreadOnly);
  res.json(notifications);
});

// PATCH /api/notifications/read-all
router.patch("/read-all", requireAuth, async (req: Request, res: Response) => {
  const result = await notificationsService.markAllRead(req.user!.id);
  res.json(result);
});

// POST /api/notifications/mark-read  (frontend compat alias)
router.post("/mark-read", requireAuth, async (req: Request, res: Response) => {
  const result = await notificationsService.markAllRead(req.user!.id);
  res.json(result);
});

// PATCH /api/notifications/:id/read
router.patch("/:id/read", requireAuth, async (req: Request, res: Response) => {
  await notificationsService.markOneRead(p(req.params.id), req.user!.id);
  res.json({ success: true });
});

export default router;
