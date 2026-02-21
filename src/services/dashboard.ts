import { prisma } from "../lib/prisma";
import { formatTask } from "./tasks";

const taskInclude = {
  assignees: { include: { user: { select: { id: true, name: true } } } },
  subtasks: { orderBy: { createdAt: "asc" as const } },
  attachments: { orderBy: { createdAt: "asc" as const } },
};

export async function getStats(userId: string) {
  const assignedTaskIds = await prisma.taskAssignee.findMany({
    where: { userId },
    select: { taskId: true },
  });
  const taskIds = assignedTaskIds.map((a) => a.taskId);

  if (taskIds.length === 0) {
    return { myTasks: 0, inProgress: 0, completed: 0, overdue: 0 };
  }

  const [myTasks, inProgress, completed, overdue] = await Promise.all([
    prisma.task.count({
      where: { id: { in: taskIds }, status: { not: "done" } },
    }),
    prisma.task.count({
      where: { id: { in: taskIds }, status: "in_progress" },
    }),
    prisma.task.count({
      where: { id: { in: taskIds }, status: "done" },
    }),
    prisma.task.count({
      where: {
        id: { in: taskIds },
        status: { not: "done" },
        deadline: { lt: new Date() },
      },
    }),
  ]);

  return { myTasks, inProgress, completed, overdue };
}

export async function getOverdueTasks(userId: string) {
  const assignedTaskIds = await prisma.taskAssignee.findMany({
    where: { userId },
    select: { taskId: true },
  });
  const taskIds = assignedTaskIds.map((a) => a.taskId);

  const tasks = await prisma.task.findMany({
    where: {
      id: { in: taskIds },
      status: { not: "done" },
      deadline: { lt: new Date() },
    },
    include: taskInclude,
    orderBy: { deadline: "asc" },
  });

  return tasks.map(formatTask);
}

export async function getCalendarTasks(userId: string, month: string) {
  const [year, mon] = month.split("-").map(Number);
  const startOfMonth = new Date(year, mon - 1, 1);
  const endOfMonth = new Date(year, mon, 0, 23, 59, 59, 999);

  const memberProjects = await prisma.projectMember.findMany({
    where: { userId },
    select: { projectId: true },
  });
  const projectIds = memberProjects.map((m) => m.projectId);

  if (projectIds.length === 0) {
    return { tasks: [], projectDeadlines: [] };
  }

  const [tasks, projects] = await Promise.all([
    prisma.task.findMany({
      where: {
        projectId: { in: projectIds },
        deadline: { gte: startOfMonth, lte: endOfMonth },
      },
      include: taskInclude,
      orderBy: { deadline: "asc" },
    }),
    prisma.project.findMany({
      where: {
        id: { in: projectIds },
        deadline: { gte: startOfMonth, lte: endOfMonth },
      },
      select: { id: true, name: true, deadline: true, color: true },
    }),
  ]);

  return {
    tasks: tasks.map(formatTask),
    projectDeadlines: projects.map((p) => ({
      id: p.id,
      name: p.name,
      deadline: p.deadline?.toISOString() ?? null,
      color: p.color,
    })),
  };
}
