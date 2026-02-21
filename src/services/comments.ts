import { prisma } from "../lib/prisma";
import { triggerPusher } from "../lib/pusher";
import { AppError } from "../middleware/errorHandler";
import type { CreateCommentInput } from "../schemas/comments";

interface MentionEntry {
  userId: string;
  name: string;
}

function formatComment(c: {
  id: string;
  taskId: string;
  userId: string;
  text: string;
  mentions: unknown;
  createdAt: Date;
  user: { name: string };
}) {
  return {
    id: c.id,
    task_id: c.taskId,
    user_id: c.userId,
    user_name: c.user.name,
    text: c.text,
    mentions: (c.mentions as MentionEntry[] | null) ?? [],
    created_at: c.createdAt.toISOString(),
  };
}

async function requireTaskMembership(taskId: string, userId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { assignees: true },
  });
  if (!task) throw new AppError(404, "Task not found");

  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: task.projectId, userId } },
  });
  if (!member) throw new AppError(403, "You are not a member of this project");

  return { task, member };
}

export async function list(taskId: string, userId: string) {
  const { task } = await requireTaskMembership(taskId, userId);
  void task;

  const comments = await prisma.comment.findMany({
    where: { taskId },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });

  return comments.map(formatComment);
}

export async function create(taskId: string, userId: string, input: CreateCommentInput) {
  const { task } = await requireTaskMembership(taskId, userId);

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  const userName = user?.name ?? "Unknown";

  const comment = await prisma.comment.create({
    data: {
      taskId,
      userId,
      userName,
      text: input.text,
      mentions: input.mentions.length > 0 ? input.mentions : undefined,
    },
    include: { user: { select: { name: true } } },
  });

  const activity = await prisma.activity.create({
    data: {
      projectId: task.projectId,
      userId,
      userName,
      userInitial: userName.charAt(0).toUpperCase(),
      action: "comment_added",
      details: `${userName} commented on ${task.title}`,
      taskId: task.id,
      taskTitle: task.title,
    },
  });

  const assigneeIds = task.assignees.map((a) => a.userId);
  const mentionedIds = input.mentions.map((m) => m.userId);
  const allTargets = [...new Set([...assigneeIds, ...mentionedIds])].filter((id) => id !== userId);

  if (allTargets.length > 0) {
    const mentionSet = new Set(mentionedIds);
    const assigneeOnly = allTargets.filter((id) => !mentionSet.has(id));
    const mentionOnly = allTargets.filter((id) => mentionSet.has(id));

    const notifications = [
      ...assigneeOnly.map((uid) => ({
        userId: uid,
        activityId: activity.id,
        text: `${userName} commented on ${task.title}`,
        taskId: task.id,
        projectId: task.projectId,
        actorName: userName,
        actorInitial: userName.charAt(0).toUpperCase(),
      })),
      ...mentionOnly.map((uid) => ({
        userId: uid,
        activityId: activity.id,
        text: `${userName} mentioned you in ${task.title}`,
        taskId: task.id,
        projectId: task.projectId,
        actorName: userName,
        actorInitial: userName.charAt(0).toUpperCase(),
      })),
    ];

    await prisma.notification.createMany({ data: notifications });
  }

  const formatted = formatComment(comment);

  triggerPusher(`private-project-${task.projectId}`, "comment:added", formatted);

  return formatted;
}
