import crypto from "crypto";
import bcrypt from "bcrypt";
import { prisma } from "../lib/prisma";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../lib/jwt";
import { env } from "../config/env";
import { AppError } from "../middleware/errorHandler";
import type { RegisterInput, LoginInput, UpdateProfileInput } from "../schemas/auth";

const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function stripPassword<T extends { password: string }>(user: T): Omit<T, "password"> {
  const { password: _, ...rest } = user;
  return rest;
}

async function createTokenPair(userId: string, email: string) {
  const tokenId = crypto.randomUUID();

  const accessToken = signAccessToken({ userId, email });
  const refreshToken = signRefreshToken({ userId, tokenId });

  await prisma.refreshToken.create({
    data: {
      id: tokenId,
      token: hashToken(refreshToken),
      userId,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  });

  return { accessToken, refreshToken };
}

export async function register(input: RegisterInput) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError(409, "Email already in use");
  }

  const hashedPassword = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      password: hashedPassword,
    },
  });

  const { accessToken, refreshToken } = await createTokenPair(user.id, user.email);

  return { user: stripPassword(user), accessToken, refreshToken };
}

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    throw new AppError(401, "Invalid credentials");
  }

  const valid = await bcrypt.compare(input.password, user.password);
  if (!valid) {
    throw new AppError(401, "Invalid credentials");
  }

  await prisma.refreshToken.deleteMany({ where: { userId: user.id } });

  const { accessToken, refreshToken } = await createTokenPair(user.id, user.email);

  return { user: stripPassword(user), accessToken, refreshToken };
}

export async function me(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, "User not found");
  }
  return stripPassword(user);
}

export async function refreshAccessToken(rawToken: string) {
  let payload: { userId: string; tokenId: string };
  try {
    payload = verifyRefreshToken(rawToken);
  } catch {
    throw new AppError(401, "Invalid refresh token");
  }

  const hashed = hashToken(rawToken);

  const stored = await prisma.refreshToken.findFirst({
    where: {
      token: hashed,
      expiresAt: { gt: new Date() },
    },
  });

  if (!stored) {
    throw new AppError(401, "Refresh token expired or revoked");
  }

  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user) {
    throw new AppError(401, "User no longer exists");
  }

  const accessToken = signAccessToken({ userId: user.id, email: user.email });

  return { accessToken };
}

export async function updateProfile(userId: string, input: UpdateProfileInput) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, "User not found");
  }

  const updateData: Record<string, string> = {};

  if (input.newPassword) {
    if (!input.currentPassword) {
      throw new AppError(400, "Current password is required to set a new password");
    }
    const valid = await bcrypt.compare(input.currentPassword, user.password);
    if (!valid) {
      throw new AppError(400, "Current password is incorrect");
    }
    updateData.password = await bcrypt.hash(input.newPassword, env.BCRYPT_ROUNDS);
  }

  if (input.email && input.email !== user.email) {
    const taken = await prisma.user.findUnique({ where: { email: input.email } });
    if (taken) {
      throw new AppError(409, "Email already in use");
    }
    updateData.email = input.email;
  }

  if (input.name) {
    updateData.name = input.name;
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: updateData,
  });

  return stripPassword(updated);
}

export async function deleteAccount(userId: string, password: string, confirmation: string) {
  if (confirmation !== "DELETE") {
    throw new AppError(400, 'You must type "DELETE" to confirm account deletion');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, "User not found");
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    throw new AppError(400, "Password is incorrect");
  }

  await prisma.user.delete({ where: { id: userId } });
}

export async function logout(rawToken: string | undefined) {
  if (!rawToken) return;
  const hashed = hashToken(rawToken);
  await prisma.refreshToken.deleteMany({ where: { token: hashed } });
}
