import {
  Task, Subtask, Attachment, TaskAssignee, TaskStatus, TaskPriority,
  MemberRole, ActivityAction, ProjectMember,
} from "@prisma/client";
import { prisma } from "../lib/prisma";
import { triggerPusher } from "../lib/pusher";
import { AppError } from "../middleware/errorHandler";
import type { CreateTaskInput, UpdateTaskInput } from "../schemas/tasks";

// ─── Types ─────────────────────────────────────────────────

type TaskRow = Task & {
  assignees: (TaskAssignee & { user: { id: string; name: string } })[];
  subtasks: Subtask[];
  attachments: Attachment[];
};

const taskInclude = {
  assignees: { include: { user: { select: { id: true, name: true } } } },
  subtasks: { orderBy: { createdAt: "asc" as const } },
  attachments: { orderBy: { createdAt: "asc" as const } },
};

// ─── Formatters ────────────────────────────────────────────

export function formatTask(t: TaskRow) {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status as string,
    priority: t.priority as string,
    assignee_id: t.assignees[0]?.userId ?? t.assigneeId ?? null,
    assignee_ids: t.assignees.map((a) => a.userId),
    project_id: t.projectId,
    deadline: t.deadline?.toISOString() ?? null,
    position: t.position,
    created_at: t.createdAt.toISOString(),
    labels: t.labels,
    subtasks: t.subtasks.map((s) => ({
      id: s.id,
      title: s.title,
      completed: s.completed,
      createdAt: s.createdAt.toISOString(),
    })),
    attachments: t.attachments.map((a) => ({
      id: a.id,
      name: a.name,
      size: a.size,
      type: a.type,
      dataUrl: a.url,
      createdAt: a.createdAt.toISOString(),
      uploadedBy: a.uploadedBy,
      uploadedByName: a.uploadedByName,
    })),
  };
}

// ─── Helpers ───────────────────────────────────────────────

async function requireMembership(projectId: string, userId: string): Promise<ProjectMember> {
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  if (!member) {
    throw new AppError(403, "You are not a member of this project");
  }
  return member;
}

function validateStatusTransition(from: TaskStatus, to: TaskStatus, role: MemberRole): void {
  if (from === to) return;

  if (role === "worker") {
    const allowed: Record<string, string[]> = {
      todo: ["in_progress"],
      in_progress: ["review"],
      review: ["in_progress"],
      done: [],
    };
    if (!allowed[from]?.includes(to)) {
      if (to === "done") {
        throw new AppError(403, "Workers must submit for review before marking done");
      }
      throw new AppError(403, "You don't have permission for this status change");
    }
  }
}

async function getUserName(userId: string): Promise<string> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  return u?.name ?? "Unknown";
}

async function createActivity(data: {
  projectId: string;
  userId: string;
  action: ActivityAction;
  details: string;
  taskId?: string;
  taskTitle?: string;
}) {
  const userName = await getUserName(data.userId);
  return prisma.activity.create({
    data: {
      projectId: data.projectId,
      userId: data.userId,
      userName,
      userInitial: userName.charAt(0).toUpperCase(),
      action: data.action,
      details: data.details,
      taskId: data.taskId,
      taskTitle: data.taskTitle,
    },
  });
}

async function notifyAssignees(
  activityId: string,
  details: string,
  projectId: string,
  taskId: string | undefined,
  actorId: string,
  targetIds: string[],
) {
  const targets = targetIds.filter((id) => id !== actorId);
  if (targets.length === 0) return;

  const actorName = await getUserName(actorId);

  await prisma.notification.createMany({
    data: targets.map((uid) => ({
      userId: uid,
      activityId,
      text: details,
      taskId,
      projectId,
      actorName,
      actorInitial: actorName.charAt(0).toUpperCase(),
    })),
  });
}


function resolveAssigneeIds(input: { assignee_ids?: string[]; assigneeIds?: string[]; assignee_id?: string | null }): string[] {
  const ids = input.assignee_ids ?? input.assigneeIds ?? [];
  if (ids.length === 0 && input.assignee_id) {
    return [input.assignee_id];
  }
  return ids;
}

// ─── Task CRUD ─────────────────────────────────────────────

export async function list(projectId: string, userId: string) {
  await requireMembership(projectId, userId);

  const tasks = await prisma.task.findMany({
    where: { projectId },
    include: taskInclude,
    orderBy: { position: "asc" },
  });

  return tasks.map(formatTask);
}

export async function create(projectId: string, userId: string, input: CreateTaskInput) {
  await requireMembership(projectId, userId);

  const assigneeIds = resolveAssigneeIds(input);

  const maxPos = await prisma.task.aggregate({
    where: { projectId, status: input.status as TaskStatus },
    _max: { position: true },
  });
  const position = input.position ?? (maxPos._max.position ?? 0) + 1000;

  const t = await prisma.task.create({
    data: {
      title: input.title,
      description: input.description,
      status: input.status as TaskStatus,
      priority: input.priority as TaskPriority,
      projectId,
      assigneeId: assigneeIds[0] ?? null,
      deadline: input.deadline ? new Date(input.deadline) : null,
      position,
      labels: input.labels,
    },
  });

  if (assigneeIds.length > 0) {
    await prisma.taskAssignee.createMany({
      data: assigneeIds.map((uid) => ({ taskId: t.id, userId: uid })),
    });
  }

  if (input.subtasks.length > 0) {
    await prisma.subtask.createMany({
      data: input.subtasks.map((s) => ({ taskId: t.id, title: s.title, completed: s.completed ?? false })),
    });
  }

  const task = await prisma.task.findUniqueOrThrow({ where: { id: t.id }, include: taskInclude });

  const userName = await getUserName(userId);
  const activity = await createActivity({
    projectId,
    userId,
    action: "task_created",
    details: `${userName} created ${task.title}`,
    taskId: task.id,
    taskTitle: task.title,
  });

  if (assigneeIds.length > 0) {
    await notifyAssignees(activity.id, activity.details, projectId, task.id, userId, assigneeIds);
  }

  const formatted = formatTask(task);
  triggerPusher(`private-project-${projectId}`, "task:created", { task: formatted });

  return formatted;
}

export async function update(taskId: string, userId: string, input: UpdateTaskInput) {
  const existing = await prisma.task.findUnique({
    where: { id: taskId },
    include: { assignees: true },
  });
  if (!existing) throw new AppError(404, "Task not found");

  const member = await requireMembership(existing.projectId, userId);

  if (input.status && input.status !== existing.status) {
    validateStatusTransition(existing.status, input.status as TaskStatus, member.role);
  }

  const newAssigneeIds = input.assignee_ids ?? input.assigneeIds;

  const updateData: Record<string, unknown> = {};
  if (input.title !== undefined) updateData.title = input.title;
  if (input.description !== undefined) updateData.description = input.description;
  if (input.status !== undefined) updateData.status = input.status;
  if (input.priority !== undefined) updateData.priority = input.priority;
  if (input.deadline !== undefined) updateData.deadline = input.deadline ? new Date(input.deadline) : null;
  if (input.position !== undefined) updateData.position = input.position;
  if (input.labels !== undefined) updateData.labels = input.labels;
  if (newAssigneeIds !== undefined) updateData.assigneeId = newAssigneeIds[0] ?? null;

  await prisma.task.update({ where: { id: taskId }, data: updateData });

  if (newAssigneeIds !== undefined) {
    await prisma.taskAssignee.deleteMany({ where: { taskId } });
    if (newAssigneeIds.length > 0) {
      await prisma.taskAssignee.createMany({
        data: newAssigneeIds.map((uid) => ({ taskId, userId: uid })),
      });
    }
  }

  if (input.subtasks !== undefined) {
    await prisma.subtask.deleteMany({ where: { taskId } });
    if (input.subtasks.length > 0) {
      await prisma.subtask.createMany({
        data: input.subtasks.map((s) => ({
          ...(s.id ? { id: s.id } : {}),
          taskId,
          title: s.title,
          completed: s.completed ?? false,
        })),
      });
    }
  }

  const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId }, include: taskInclude });

  const userName = await getUserName(userId);

  if (input.status && input.status !== existing.status) {
    const moveActivity = await createActivity({
      projectId: existing.projectId,
      userId,
      action: "task_moved",
      details: `${userName} moved ${task.title} from ${existing.status} to ${input.status}`,
      taskId: task.id,
      taskTitle: task.title,
    });

    const allAssigneeIds = task.assignees.map((a) => a.userId);
    await notifyAssignees(moveActivity.id, moveActivity.details, existing.projectId, task.id, userId, allAssigneeIds);

    if (input.status === "done") {
      await createActivity({
        projectId: existing.projectId,
        userId,
        action: "task_completed",
        details: `${userName} completed ${task.title}`,
        taskId: task.id,
        taskTitle: task.title,
      });
    }
  }

  if (newAssigneeIds !== undefined) {
    const oldIds = new Set(existing.assignees.map((a) => a.userId));
    const newlyAssigned = newAssigneeIds.filter((id) => !oldIds.has(id));
    if (newlyAssigned.length > 0) {
      const assignActivity = await createActivity({
        projectId: existing.projectId,
        userId,
        action: "task_assigned",
        details: `${userName} assigned ${task.title}`,
        taskId: task.id,
        taskTitle: task.title,
      });
      await notifyAssignees(assignActivity.id, `You were assigned to ${task.title}`, existing.projectId, task.id, userId, newlyAssigned);
    }
  }

  const formatted = formatTask(task);
  triggerPusher(`private-project-${existing.projectId}`, "task:updated", { task: formatted });

  return formatted;
}

export async function remove(taskId: string, userId: string) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) throw new AppError(404, "Task not found");

  const member = await requireMembership(task.projectId, userId);
  if (member.role !== "owner" && member.role !== "admin") {
    throw new AppError(403, "Only owners and admins can delete tasks");
  }

  await prisma.task.delete({ where: { id: taskId } });

  triggerPusher(`private-project-${task.projectId}`, "task:deleted", { taskId });
}

// ─── Subtask operations ────────────────────────────────────

export async function createSubtask(taskId: string, userId: string, data: { title: string }) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) throw new AppError(404, "Task not found");
  await requireMembership(task.projectId, userId);

  const subtask = await prisma.subtask.create({
    data: { taskId, title: data.title },
  });

  return {
    id: subtask.id,
    title: subtask.title,
    completed: subtask.completed,
    createdAt: subtask.createdAt.toISOString(),
  };
}

export async function updateSubtask(
  subtaskId: string,
  userId: string,
  data: { title?: string; completed?: boolean },
) {
  const subtask = await prisma.subtask.findUnique({
    where: { id: subtaskId },
    include: { task: true },
  });
  if (!subtask) throw new AppError(404, "Subtask not found");
  await requireMembership(subtask.task.projectId, userId);

  const wasCompleted = subtask.completed;

  const updated = await prisma.subtask.update({
    where: { id: subtaskId },
    data: {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.completed !== undefined && { completed: data.completed }),
    },
  });

  if (data.completed === true && !wasCompleted) {
    const userName = await getUserName(userId);
    await createActivity({
      projectId: subtask.task.projectId,
      userId,
      action: "subtask_completed",
      details: `${userName} completed subtask "${updated.title}"`,
      taskId: subtask.taskId,
      taskTitle: subtask.task.title,
    });
  }

  return {
    id: updated.id,
    title: updated.title,
    completed: updated.completed,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function deleteSubtask(subtaskId: string, userId: string) {
  const subtask = await prisma.subtask.findUnique({
    where: { id: subtaskId },
    include: { task: true },
  });
  if (!subtask) throw new AppError(404, "Subtask not found");
  await requireMembership(subtask.task.projectId, userId);

  await prisma.subtask.delete({ where: { id: subtaskId } });
}

// ─── Attachment operations ─────────────────────────────────

export async function addAttachment(
  taskId: string,
  userId: string,
  data: { name: string; size: number; type: string; url?: string; dataUrl?: string },
) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) throw new AppError(404, "Task not found");
  await requireMembership(task.projectId, userId);

  const userName = await getUserName(userId);
  const fileUrl = data.url ?? data.dataUrl ?? "";

  const attachment = await prisma.attachment.create({
    data: {
      taskId,
      name: data.name,
      size: data.size,
      type: data.type,
      url: fileUrl,
      uploadedBy: userId,
      uploadedByName: userName,
    },
  });

  return {
    id: attachment.id,
    name: attachment.name,
    size: attachment.size,
    type: attachment.type,
    dataUrl: attachment.url,
    createdAt: attachment.createdAt.toISOString(),
    uploadedBy: attachment.uploadedBy,
    uploadedByName: attachment.uploadedByName,
  };
}

export async function removeAttachment(attachmentId: string, userId: string) {
  const attachment = await prisma.attachment.findUnique({
    where: { id: attachmentId },
    include: { task: true },
  });
  if (!attachment) throw new AppError(404, "Attachment not found");

  if (attachment.uploadedBy !== userId) {
    const member = await requireMembership(attachment.task.projectId, userId);
    if (member.role !== "owner" && member.role !== "admin") {
      throw new AppError(403, "Only the uploader or project owners/admins can delete attachments");
    }
  }

  await prisma.attachment.delete({ where: { id: attachmentId } });
}
