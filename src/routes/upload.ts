import { Router, Request, Response } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth";
import { upload } from "../services/upload";
import { AppError } from "../middleware/errorHandler";

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const router = Router();

router.post(
  "/upload",
  requireAuth,
  uploadMiddleware.single("file"),
  async (req: Request, res: Response) => {
    if (!req.file) {
      throw new AppError(400, "No file provided");
    }
    const result = await upload(req.file, req.user!.id);
    res.json(result);
  },
);

export default router;
