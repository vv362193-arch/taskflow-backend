import { z } from "zod";

const taskStatus = z.enum(["todo", "in_progress", "review", "done"]);
const taskPriority = z.enum(["low", "medium", "high", "urgent"]);

const subtaskInput = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  completed: z.boolean().default(false),
  createdAt: z.string().optional(),
});

export const createTaskSchema = z.object({
  params: z.object({
    projectId: z.string().uuid(),
  }),
  body: z.object({
    title: z.string().min(1).max(200),
    description: z.string().max(5000).default(""),
    status: taskStatus.default("todo"),
    priority: taskPriority.default("medium"),
    assignee_id: z.string().uuid().nullable().optional(),
    assignee_ids: z.array(z.string().uuid()).default([]),
    assigneeIds: z.array(z.string().uuid()).optional(),
    project_id: z.string().uuid().optional(),
    deadline: z.string().nullable().optional(),
    position: z.number().optional(),
    labels: z.array(z.string()).default([]),
    subtasks: z.array(subtaskInput).default([]),
    attachments: z.array(z.any()).default([]),
  }),
});

export const updateTaskSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    title: z.string().min(1).max(200).optional(),
    description: z.string().max(5000).optional(),
    status: taskStatus.optional(),
    priority: taskPriority.optional(),
    assignee_id: z.string().uuid().nullable().optional(),
    assignee_ids: z.array(z.string().uuid()).optional(),
    assigneeIds: z.array(z.string().uuid()).optional(),
    project_id: z.string().uuid().optional(),
    deadline: z.string().nullable().optional(),
    position: z.number().optional(),
    labels: z.array(z.string()).optional(),
    subtasks: z.array(subtaskInput).optional(),
    attachments: z.array(z.any()).optional(),
  }),
});

export const createSubtaskSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    title: z.string().min(1).max(200),
  }),
});

export const updateSubtaskSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    title: z.string().min(1).max(200).optional(),
    completed: z.boolean().optional(),
  }),
});

export const addAttachmentSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1),
    size: z.number(),
    type: z.string().min(1),
    url: z.string().optional(),
    dataUrl: z.string().optional(),
  }),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>["body"];
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>["body"];
