import { Notification } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { triggerPusher } from "../lib/pusher";
import { AppError } from "../middleware/errorHandler";

function formatNotification(n: Notification) {
  return {
    id: n.id,
    userId: n.userId,
    activityId: n.activityId,
    read: n.read,
    createdAt: n.createdAt.toISOString(),
    text: n.text,
    taskId: n.taskId ?? undefined,
    projectId: n.projectId ?? undefined,
    actorInitial: n.actorInitial,
    actorName: n.actorName,
  };
}

export async function list(userId: string, unreadOnly = false) {
  const where: Record<string, unknown> = { userId };
  if (unreadOnly) where.read = false;

  const notifications = await prisma.notification.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return notifications.map(formatNotification);
}

export async function markAllRead(userId: string) {
  const result = await prisma.notification.updateMany({
    where: { userId, read: false },
    data: { read: true },
  });
  return { count: result.count };
}

export async function markOneRead(notificationId: string, userId: string) {
  const notif = await prisma.notification.findUnique({ where: { id: notificationId } });
  if (!notif) throw new AppError(404, "Notification not found");
  if (notif.userId !== userId) throw new AppError(403, "Not your notification");

  await prisma.notification.update({
    where: { id: notificationId },
    data: { read: true },
  });
}

export async function createNotification(data: {
  userId: string;
  activityId: string;
  text: string;
  taskId?: string;
  projectId?: string;
  actorName: string;
  actorInitial: string;
}) {
  const notif = await prisma.notification.create({ data });
  const formatted = formatNotification(notif);

  triggerPusher(`private-user-${data.userId}`, "notification", formatted);

  return formatted;
}
