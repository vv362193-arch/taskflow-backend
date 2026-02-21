import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createTaskSchema,
  updateTaskSchema,
  createSubtaskSchema,
  updateSubtaskSchema,
  addAttachmentSchema,
} from "../schemas/tasks";
import * as tasksService from "../services/tasks";

function p(val: string | string[] | undefined): string {
  return (Array.isArray(val) ? val[0] : val) ?? "";
}

// ─── Project-scoped task routes (mounted at /api/projects) ──

export const projectTasksRouter = Router();

// GET /api/projects/:projectId/tasks
projectTasksRouter.get("/:projectId/tasks", requireAuth, async (req: Request, res: Response) => {
  const tasks = await tasksService.list(p(req.params.projectId), req.user!.id);
  res.json(tasks);
});

// POST /api/projects/:projectId/tasks
projectTasksRouter.post(
  "/:projectId/tasks",
  requireAuth,
  validate(createTaskSchema),
  async (req: Request, res: Response) => {
    const task = await tasksService.create(p(req.params.projectId), req.user!.id, req.body);
    res.status(201).json(task);
  },
);

// ─── Task routes (mounted at /api/tasks) ────────────────────

export const taskRouter = Router();

const updateHandler = async (req: Request, res: Response) => {
  const task = await tasksService.update(p(req.params.id), req.user!.id, req.body);
  res.json(task);
};

// PUT|PATCH /api/tasks/:id
taskRouter.put("/:id", requireAuth, validate(updateTaskSchema), updateHandler);
taskRouter.patch("/:id", requireAuth, validate(updateTaskSchema), updateHandler);

// DELETE /api/tasks/:id
taskRouter.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  await tasksService.remove(p(req.params.id), req.user!.id);
  res.json({ success: true });
});

// POST /api/tasks/:id/subtasks
taskRouter.post(
  "/:id/subtasks",
  requireAuth,
  validate(createSubtaskSchema),
  async (req: Request, res: Response) => {
    const subtask = await tasksService.createSubtask(p(req.params.id), req.user!.id, req.body);
    res.status(201).json(subtask);
  },
);

// POST /api/tasks/:id/attachments
taskRouter.post(
  "/:id/attachments",
  requireAuth,
  validate(addAttachmentSchema),
  async (req: Request, res: Response) => {
    const attachment = await tasksService.addAttachment(p(req.params.id), req.user!.id, req.body);
    res.status(201).json(attachment);
  },
);

// ─── Subtask routes (mounted at /api/subtasks) ─────────────

export const subtaskRouter = Router();

// PATCH /api/subtasks/:id
subtaskRouter.patch(
  "/:id",
  requireAuth,
  validate(updateSubtaskSchema),
  async (req: Request, res: Response) => {
    const subtask = await tasksService.updateSubtask(p(req.params.id), req.user!.id, req.body);
    res.json(subtask);
  },
);

// DELETE /api/subtasks/:id
subtaskRouter.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  await tasksService.deleteSubtask(p(req.params.id), req.user!.id);
  res.json({ success: true });
});

// ─── Attachment routes (mounted at /api/attachments) ────────

export const attachmentRouter = Router();

// DELETE /api/attachments/:id
attachmentRouter.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  await tasksService.removeAttachment(p(req.params.id), req.user!.id);
  res.json({ success: true });
});
