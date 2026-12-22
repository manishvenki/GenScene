import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env";
import { connectDB, getDbStatus } from "./config/db";
import { ensureStorageDirs } from "./config/storage";
import { errorHandler } from "./middleware/error";
import { apiRateLimiter } from "./middleware/security";

import authRoutes from "./routes/auth";
import dashboardRoutes from "./routes/dashboard";
import projectRoutes from "./routes/projects";
import documentRoutes from "./routes/documents";
import websiteRoutes from "./routes/websites";
import generateRoutes from "./routes/generate";
import sceneRoutes from "./routes/scenes";
import voiceRoutes from "./routes/voices";
import subtitleRoutes from "./routes/subtitles";
import mediaRoutes from "./routes/media";
import renderRoutes from "./routes/renders";
import exportRoutes from "./routes/exports";
import settingsRoutes from "./routes/settings";

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin: env.FRONTEND_URL.split(",").map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
if (env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}
app.use("/api", apiRateLimiter);

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "genscene-api",
    database: getDbStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/websites", websiteRoutes);
app.use("/api/generate", generateRoutes);
app.use("/api/scenes", sceneRoutes);
app.use("/api/voices", voiceRoutes);
app.use("/api/subtitles", subtitleRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/renders", renderRoutes);
app.use("/api/exports", exportRoutes);
app.use("/api/settings", settingsRoutes);

app.use(errorHandler);

async function start() {
  ensureStorageDirs();
  await connectDB();
  console.log(`[GenScene API] MongoDB connected: ${getDbStatus().dbName}`);
  const server = app.listen(env.API_PORT, () => {
    console.log(`[GenScene API] Listening on http://localhost:${env.API_PORT}`);
    console.log(`[GenScene API] Allowed CORS origin: ${env.FRONTEND_URL}`);
    console.log(`[GenScene API] AI Service URL: ${env.AI_SERVICE_URL}`);
  });
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `[GenScene API] Port ${env.API_PORT} is already in use. Stop the process using port ${env.API_PORT} or update BACKEND_PORT in .env.`
      );
      process.exit(1);
    }
    throw err;
  });
}

if (require.main === module) {
  start().catch((err) => {
    console.error("[GenScene API] Fatal startup error:", err);
    process.exit(1);
  });
}

export default app;
