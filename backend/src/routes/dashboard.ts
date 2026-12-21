import { Router } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { getStorageStats } from "../config/storage";
import { getDbStatus } from "../config/db";
import { Export } from "../models/Export";
import { Project } from "../models/Project";
import { RenderJob } from "../models/RenderJob";

const router = Router();

router.get("/stats", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const ownerId = req.userId!;
    const [projects, exportsList, activeJobs] = await Promise.all([
      Project.find({ ownerId }).sort({ updatedAt: -1 }).lean(),
      Export.find({ ownerId }).sort({ createdAt: -1 }).limit(6).lean(),
      RenderJob.find({ ownerId, status: { $in: ["queued", "preparing", "narrating", "composing", "encoding", "verifying"] } })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const statusCounts: Record<string, number> = {
      Draft: 0,
      Analysing: 0,
      "Script Ready": 0,
      Generating: 0,
      Rendering: 0,
      Completed: 0,
      Failed: 0,
    };
    let totalRenderingTimeSec = 0;
    let geminiCalls = 0;
    let groqCalls = 0;
    let tokensUsed = 0;
    let ttsCalls = 0;

    for (const p of projects) {
      statusCounts[p.status] = (statusCounts[p.status] || 0) + 1;
      totalRenderingTimeSec += p.renderTimeSec || 0;
      geminiCalls += p.aiUsage?.geminiCalls || 0;
      groqCalls += p.aiUsage?.groqCalls || 0;
      tokensUsed += p.aiUsage?.tokensUsed || 0;
      ttsCalls += p.aiUsage?.ttsCalls || 0;
    }

    const storage = getStorageStats();
    const db = getDbStatus();

    res.json({
      totals: {
        totalProjects: projects.length,
        completedVideos: statusCounts.Completed,
        processingVideos: statusCounts.Analysing + statusCounts.Generating + statusCounts.Rendering + activeJobs.length,
        failedGenerations: statusCounts.Failed,
        totalRenderingTimeSec: Number(totalRenderingTimeSec.toFixed(1)),
      },
      statusCounts,
      aiUsage: { geminiCalls, groqCalls, tokensUsed, ttsCalls },
      storage,
      database: db,
      recentProjects: projects.slice(0, 8),
      recentExports: exportsList,
      activeJobs,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
