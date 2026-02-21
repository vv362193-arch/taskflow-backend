import { ActivityAction } from "@prisma/client";
import { prisma } from "../lib/prisma";

interface ListOptions {
  projectId?: string;
  taskId?: string;
  type?: string;
  limit?: number;
}

function formatActivity(a: {
  id: string;
  projectId: string;
  userId: string;
  userName: string;
  userInitial: string;
  action: ActivityAction;
  details: string;
  taskId: string | null;
  taskTitle: string | null;
  createdAt: Date;
}) {
  return {
    id: a.id,
    projectId: a.projectId,
    userId: a.userId,
    userName: a.userName,
    userInitial: a.userInitial,
    action: a.action as string,
    details: a.details,
    taskId: a.taskId ?? undefined,
    taskTitle: a.taskTitle ?? undefined,
    createdAt: a.createdAt.toISOString(),
  };
}

export async function list(userId: string, options: ListOptions = {}) {
  const memberProjects = await prisma.projectMember.findMany({
    where: { userId },
    select: { projectId: true },
  });
  const projectIds = memberProjects.map((m) => m.projectId);

  if (projectIds.length === 0) return [];

  const where: Record<string, unknown> = {
    projectId: options.projectId
      ? { in: projectIds.includes(options.projectId) ? [options.projectId] : [] }
      : { in: projectIds },
  };

  if (options.taskId) {
    where.taskId = options.taskId;
  }

  if (options.type) {
    where.action = options.type as ActivityAction;
  }

  const activities = await prisma.activity.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: options.limit ?? 50,
  });

  return activities.map(formatActivity);
}

export async function getForProject(projectId: string, limit = 50) {
  const activities = await prisma.activity.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return activities.map(formatActivity);
}

export async function getForTask(taskId: string, limit = 50) {
  const activities = await prisma.activity.findMany({
    where: { taskId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return activities.map(formatActivity);
}
