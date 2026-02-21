import { Router, Request, Response } from "express";
import { pusher } from "../lib/pusher";
import { isPusherConfigured } from "../config/env";
import { requireAuth } from "../middleware/auth";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";

const router = Router();

router.post("/auth", requireAuth, async (req: Request, res: Response) => {
  if (!isPusherConfigured() || !pusher) {
    res.status(503).json({ error: "Real-time not configured" });
    return;
  }

  const socketId = req.body.socket_id as string;
  const channelName = req.body.channel_name as string;

  if (!socketId || !channelName) {
    throw new AppError(400, "Missing socket_id or channel_name");
  }

  const userId = req.user!.id;

  if (channelName.startsWith("private-user-")) {
    const channelUserId = channelName.replace("private-user-", "");
    if (channelUserId !== userId) {
      throw new AppError(403, "Forbidden: channel user mismatch");
    }
    const authResponse = pusher.authorizeChannel(socketId, channelName);
    res.json(authResponse);
    return;
  }

  if (channelName.startsWith("private-project-")) {
    const projectId = channelName.replace("private-project-", "");
    const membership = await prisma.projectMember.findFirst({
      where: { projectId, userId },
    });
    if (!membership) {
      throw new AppError(403, "Forbidden: not a member of this project");
    }
    const authResponse = pusher.authorizeChannel(socketId, channelName);
    res.json(authResponse);
    return;
  }

  if (channelName.startsWith("presence-project-")) {
    const projectId = channelName.replace("presence-project-", "");
    const membership = await prisma.projectMember.findFirst({
      where: { projectId, userId },
    });
    if (!membership) {
      throw new AppError(403, "Forbidden: not a member of this project");
    }
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true },
    });
    const presenceData = {
      user_id: userId,
      user_info: { name: user?.name ?? "", email: user?.email ?? "" },
    };
    const authResponse = pusher.authorizeChannel(
      socketId,
      channelName,
      presenceData,
    );
    res.json(authResponse);
    return;
  }

  throw new AppError(403, "Forbidden: unknown channel type");
});

export default router;
