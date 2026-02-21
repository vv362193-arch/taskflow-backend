import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { registerSchema, loginSchema, updateProfileSchema, deleteAccountSchema } from "../schemas/auth";
import * as authService from "../services/auth";
import { env } from "../config/env";

const router = Router();

const COOKIE_NAME = "taskflow_refresh";

const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api/auth",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

// POST /api/auth/register
router.post("/register", validate(registerSchema), async (req: Request, res: Response) => {
  const { user, accessToken, refreshToken } = await authService.register(req.body);
  res.cookie(COOKIE_NAME, refreshToken, cookieOptions);
  res.status(201).json({ token: accessToken, user });
});

// POST /api/auth/login
router.post("/login", validate(loginSchema), async (req: Request, res: Response) => {
  const { user, accessToken, refreshToken } = await authService.login(req.body);
  res.cookie(COOKIE_NAME, refreshToken, cookieOptions);
  res.json({ token: accessToken, user });
});

// POST /api/auth/refresh
router.post("/refresh", async (req: Request, res: Response) => {
  const rawToken = req.cookies?.[COOKIE_NAME];
  if (!rawToken) {
    res.status(401).json({ error: "No refresh token" });
    return;
  }
  const { accessToken } = await authService.refreshAccessToken(rawToken);
  res.json({ token: accessToken });
});

// GET /api/auth/me
router.get("/me", requireAuth, async (req: Request, res: Response) => {
  const user = await authService.me(req.user!.id);
  res.json({ user });
});

// PATCH /api/auth/me
router.patch("/me", requireAuth, validate(updateProfileSchema), async (req: Request, res: Response) => {
  const user = await authService.updateProfile(req.user!.id, req.body);
  res.json({ user });
});

// DELETE /api/auth/me
router.delete("/me", requireAuth, validate(deleteAccountSchema), async (req: Request, res: Response) => {
  await authService.deleteAccount(req.user!.id, req.body.password, req.body.confirmation);
  res.clearCookie(COOKIE_NAME, { path: "/api/auth" });
  res.json({ success: true });
});

// POST /api/auth/logout
router.post("/logout", async (req: Request, res: Response) => {
  const rawToken = req.cookies?.[COOKIE_NAME];
  await authService.logout(rawToken);
  res.clearCookie(COOKIE_NAME, { path: "/api/auth" });
  res.json({ success: true });
});

export default router;
