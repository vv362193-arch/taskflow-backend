import "express-async-errors";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import authRoutes from "./routes/auth";
import projectRoutes from "./routes/projects";
import { projectTasksRouter, taskRouter, subtaskRouter, attachmentRouter } from "./routes/tasks";
import commentRoutes from "./routes/comments";
import labelRoutes from "./routes/labels";
import activityRoutes from "./routes/activities";
import notificationRoutes from "./routes/notifications";
import dashboardRoutes from "./routes/dashboard";
import analyticsRoutes from "./routes/analytics";
import uploadRoutes from "./routes/upload";
import pusherRoutes from "./routes/pusher";

const app = express();

app.use(helmet());
app.use(cors({
  origin: env.CORS_ORIGIN,
  credentials: true,
}));
app.use(express.json({ limit: "10mb" }));
app.use(cookieParser());
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/projects", projectTasksRouter);
app.use("/api/tasks", taskRouter);
app.use("/api/subtasks", subtaskRouter);
app.use("/api/attachments", attachmentRouter);
app.use("/api/tasks", commentRoutes);
app.use("/api/labels", labelRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api", uploadRoutes);
app.use("/api/pusher", pusherRoutes);

app.use(errorHandler);

export default app;
