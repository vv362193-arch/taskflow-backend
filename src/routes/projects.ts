import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createProjectSchema,
  updateProjectSchema,
  inviteMemberSchema,
  updateMemberRoleSchema,
  removeMemberSchema,
  transferOwnershipSchema,
} from "../schemas/projects";
import * as projectsService from "../services/projects";

const router = Router();

function p(val: string | string[] | undefined): string {
  return (Array.isArray(val) ? val[0] : val) ?? "";
}

// GET /api/projects
router.get("/", requireAuth, async (req: Request, res: Response) => {
  const projects = await projectsService.list(req.user!.id);
  res.json(projects);
});

// POST /api/projects
router.post("/", requireAuth, validate(createProjectSchema), async (req: Request, res: Response) => {
  const project = await projectsService.create(req.user!.id, req.body);
  res.status(201).json(project);
});

// PUT|PATCH /api/projects/:id  (frontend uses PUT)
const updateHandler = async (req: Request, res: Response) => {
  const project = await projectsService.update(p(req.params.id), req.user!.id, req.body);
  res.json(project);
};
router.put("/:id", requireAuth, validate(updateProjectSchema), updateHandler);
router.patch("/:id", requireAuth, validate(updateProjectSchema), updateHandler);

// DELETE /api/projects/:id
router.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  await projectsService.remove(p(req.params.id), req.user!.id);
  res.json({ success: true });
});

// GET /api/projects/:id/members
router.get("/:id/members", requireAuth, async (req: Request, res: Response) => {
  const members = await projectsService.getMembers(p(req.params.id));
  res.json(members);
});

// POST /api/projects/:id/members
router.post("/:id/members", requireAuth, validate(inviteMemberSchema), async (req: Request, res: Response) => {
  const member = await projectsService.invite(p(req.params.id), req.user!.id, req.body);
  res.status(201).json(member);
});

// PUT|PATCH /api/projects/:id/members/:userId/role  (frontend uses PUT)
const updateRoleHandler = async (req: Request, res: Response) => {
  const member = await projectsService.updateMemberRole(
    p(req.params.id),
    p(req.params.userId),
    req.user!.id,
    req.body.role,
  );
  res.json(member);
};
router.put("/:id/members/:userId/role", requireAuth, validate(updateMemberRoleSchema), updateRoleHandler);
router.patch("/:id/members/:userId/role", requireAuth, validate(updateMemberRoleSchema), updateRoleHandler);

// DELETE /api/projects/:id/members/:memberId
router.delete("/:id/members/:memberId", requireAuth, validate(removeMemberSchema), async (req: Request, res: Response) => {
  await projectsService.removeMember(p(req.params.id), p(req.params.memberId), req.user!.id);
  res.json({ success: true });
});

// POST /api/projects/:id/transfer-ownership  (frontend path)
router.post("/:id/transfer-ownership", requireAuth, validate(transferOwnershipSchema), async (req: Request, res: Response) => {
  const project = await projectsService.transferOwnership(p(req.params.id), req.user!.id, req.body);
  res.json(project);
});

export default router;
