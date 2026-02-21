import { z } from "zod";

const projectColor = z.enum(["indigo", "emerald", "amber", "red", "pink", "cyan"]);
const memberRole = z.enum(["admin", "responsible", "worker"]);

export const createProjectSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(2000).default(""),
    owner_id: z.string().uuid().optional(),
    color: projectColor.default("indigo"),
    deadline: z.string().datetime().optional().nullable(),
  }),
});

export const updateProjectSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(2000).optional(),
    color: projectColor.optional().nullable(),
    deadline: z.string().datetime().optional().nullable(),
  }),
});

export const inviteMemberSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    email: z.string().email(),
    role: memberRole.default("worker"),
  }),
});

export const updateMemberRoleSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
    userId: z.string().uuid(),
  }),
  body: z.object({
    role: memberRole,
  }),
});

export const removeMemberSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
    memberId: z.string().uuid(),
  }),
});

export const transferOwnershipSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    currentOwnerId: z.string().uuid().optional(),
    newOwnerId: z.string().uuid(),
    currentOwnerNewRole: memberRole.default("admin"),
  }),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>["body"];
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>["body"];
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>["body"];
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>["body"];
export type TransferOwnershipInput = z.infer<typeof transferOwnershipSchema>["body"];
