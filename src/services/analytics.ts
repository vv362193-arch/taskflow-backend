import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";

export async function get(userId: string, projectId?: string) {
  if (!projectId) {
    throw new AppError(400, "projectId is required");
  }

  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  if (!member) {
    throw new AppError(403, "You are not a member of this project");
  }

  const tasks = await prisma.task.findMany({
    where: { projectId },
    include: {
      assignees: { include: { user: { select: { id: true, name: true } } } },
    },
  });

  const statusCounts = { todo: 0, in_progress: 0, review: 0, done: 0 };
  const priorityCounts = { low: 0, medium: 0, high: 0, urgent: 0 };
  let overdueCount = 0;
  const now = new Date();

  for (const t of tasks) {
    statusCounts[t.status] = (statusCounts[t.status] ?? 0) + 1;
    priorityCounts[t.priority] = (priorityCounts[t.priority] ?? 0) + 1;
    if (t.deadline && t.deadline < now && t.status !== "done") {
      overdueCount++;
    }
  }

  const totalTasks = tasks.length;
  const completionRate = totalTasks > 0 ? Math.round((statusCounts.done / totalTasks) * 1000) / 10 : 0;
  const inProgressCount = statusCounts.in_progress;

  const members = await prisma.projectMember.findMany({
    where: { projectId },
    include: { user: { select: { id: true, name: true } } },
  });

  const memberStats = members.map((m) => {
    const memberTasks = tasks.filter((t) =>
      t.assignees.some((a) => a.userId === m.userId),
    );
    return {
      id: m.userId,
      name: m.user.name,
      total: memberTasks.length,
      done: memberTasks.filter((t) => t.status === "done").length,
    };
  });

  return {
    statusCounts,
    priorityCounts,
    completionRate,
    overdueCount,
    totalTasks,
    inProgressCount,
    memberStats,
  };
}
