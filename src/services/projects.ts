import { Project, ProjectMember, User, MemberRole } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { triggerPusher } from "../lib/pusher";
import { AppError } from "../middleware/errorHandler";
import type { CreateProjectInput, UpdateProjectInput, InviteMemberInput, TransferOwnershipInput } from "../schemas/projects";

// ─── Formatters ────────────────────────────────────────────

type ProjectRow = Project & { _count?: { members: number; tasks: number } };
type MemberRow = ProjectMember & { user: Pick<User, "id" | "name" | "email" | "avatarUrl"> };

export function formatProject(p: ProjectRow) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    owner_id: p.ownerId,
    created_at: p.createdAt.toISOString(),
    deadline: p.deadline?.toISOString() ?? null,
    color: p.color ?? undefined,
    memberCount: p._count?.members,
    taskCount: p._count?.tasks,
  };
}

export function formatMember(m: MemberRow) {
  return {
    id: m.id,
    project_id: m.projectId,
    user_id: m.userId,
    role: m.role as string,
    joined_at: m.joinedAt.toISOString(),
    profile: {
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
    },
  };
}

// ─── Helpers ───────────────────────────────────────────────

async function requireRole(projectId: string, userId: string, allowed: MemberRole[]): Promise<ProjectMember> {
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  if (!member || !allowed.includes(member.role)) {
    throw new AppError(403, "You don't have permission for this action");
  }
  return member;
}


// ─── Service functions ─────────────────────────────────────

export async function list(userId: string) {
  const projects = await prisma.project.findMany({
    where: { members: { some: { userId } } },
    include: { _count: { select: { members: true, tasks: true } } },
    orderBy: { createdAt: "desc" },
  });
  return projects.map(formatProject);
}

export async function create(userId: string, input: CreateProjectInput) {
  const project = await prisma.project.create({
    data: {
      name: input.name,
      description: input.description,
      ownerId: userId,
      color: input.color ?? undefined,
      deadline: input.deadline ? new Date(input.deadline) : undefined,
    },
    include: { _count: { select: { members: true, tasks: true } } },
  });

  await prisma.projectMember.create({
    data: {
      projectId: project.id,
      userId,
      role: "owner",
    },
  });

  return formatProject({ ...project, _count: { members: 1, tasks: 0 } });
}

export async function update(projectId: string, userId: string, input: UpdateProjectInput) {
  await requireRole(projectId, userId, ["owner", "admin"]);

  const project = await prisma.project.update({
    where: { id: projectId },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.deadline !== undefined && { deadline: input.deadline ? new Date(input.deadline) : null }),
    },
    include: { _count: { select: { members: true, tasks: true } } },
  });

  return formatProject(project);
}

export async function remove(projectId: string, userId: string) {
  await requireRole(projectId, userId, ["owner"]);
  await prisma.project.delete({ where: { id: projectId } });
}

export async function getMembers(projectId: string) {
  const members = await prisma.projectMember.findMany({
    where: { projectId },
    include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
    orderBy: { joinedAt: "asc" },
  });
  return members.map(formatMember);
}

export async function invite(projectId: string, inviterId: string, input: InviteMemberInput) {
  await requireRole(projectId, inviterId, ["owner", "admin"]);

  const targetUser = await prisma.user.findUnique({ where: { email: input.email } });
  if (!targetUser) {
    throw new AppError(404, "User not found — they must register first");
  }

  const existing = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: targetUser.id } },
  });
  if (existing) {
    throw new AppError(409, "User is already a member of this project");
  }

  const member = await prisma.projectMember.create({
    data: {
      projectId,
      userId: targetUser.id,
      role: input.role as MemberRole,
    },
    include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
  });

  const inviter = await prisma.user.findUnique({ where: { id: inviterId }, select: { name: true } });
  const inviterName = inviter?.name ?? "Unknown";

  await prisma.activity.create({
    data: {
      projectId,
      userId: inviterId,
      userName: inviterName,
      userInitial: inviterName.charAt(0).toUpperCase(),
      action: "member_invited",
      details: `${inviterName} invited ${targetUser.name}`,
    },
  });

  const formatted = formatMember(member);
  triggerPusher(`private-project-${projectId}`, "member:joined", formatted);

  return formatted;
}

export async function updateMemberRole(
  projectId: string,
  targetUserId: string,
  requesterId: string,
  newRole: string,
) {
  await requireRole(projectId, requesterId, ["owner"]);

  if (targetUserId === requesterId) {
    throw new AppError(400, "You cannot change your own role");
  }

  if (newRole === "owner") {
    throw new AppError(400, "Cannot set role to owner through this endpoint. Use transfer ownership instead.");
  }

  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: targetUserId } },
  });
  if (!member) {
    throw new AppError(404, "Member not found");
  }

  const updated = await prisma.projectMember.update({
    where: { id: member.id },
    data: { role: newRole as MemberRole },
    include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
  });

  return formatMember(updated);
}

export async function removeMember(projectId: string, memberId: string, requesterId: string) {
  await requireRole(projectId, requesterId, ["owner", "admin"]);

  const member = await prisma.projectMember.findUnique({ where: { id: memberId } });
  if (!member || member.projectId !== projectId) {
    throw new AppError(404, "Member not found");
  }

  if (member.role === "owner") {
    throw new AppError(400, "Cannot remove the project owner");
  }

  await prisma.projectMember.delete({ where: { id: memberId } });
}

export async function transferOwnership(
  projectId: string,
  requesterId: string,
  input: TransferOwnershipInput,
) {
  await requireRole(projectId, requesterId, ["owner"]);

  const newOwnerMember = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: input.newOwnerId } },
  });
  if (!newOwnerMember) {
    throw new AppError(404, "New owner must be a member of the project");
  }

  const oldOwnerNewRole = (input.currentOwnerNewRole ?? "admin") as MemberRole;

  await prisma.project.update({
    where: { id: projectId },
    data: { ownerId: input.newOwnerId },
  });

  await prisma.projectMember.update({
    where: { projectId_userId: { projectId, userId: input.newOwnerId } },
    data: { role: "owner" },
  });

  await prisma.projectMember.update({
    where: { projectId_userId: { projectId, userId: requesterId } },
    data: { role: oldOwnerNewRole },
  });

  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    include: { _count: { select: { members: true, tasks: true } } },
  });

  return formatProject(project);
}
