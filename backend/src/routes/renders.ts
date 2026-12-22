import { Router } from "express";
import { z } from "zod";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { Project } from "../models/Project";
import { RenderJob } from "../models/RenderJob";
import { cancelRenderJob, executeRenderJob } from "../services/renderPipeline";
import {
  detectHardwareEncoders,
  detectSystemResources,
  ENCODING_PROFILES,
} from "../services/videoEncoder";

const router = Router();

const StartRenderSchema = z.object({
  projectId: z.string(),
  resolution: z.enum(["1920x1080", "1080x1920", "1080x1080"]).optional(),
  fps: z.union([z.literal(24), z.literal(25), z.literal(30)]).optional(),
  quality: z.enum(["fast", "balanced", "high", "draft", "standard"]).default("balanced"),
  burnSubtitles: z.boolean().default(true),
  includeMusic: z.boolean().default(true),
  incrementalEnabled: z.boolean().default(true),
});

router.get("/capabilities", requireAuth, async (_req, res, next) => {
  try {
    const [encoders, resources] = await Promise.all([
      detectHardwareEncoders(),
      Promise.resolve(detectSystemResources()),
    ]);
    res.json({
      profiles: Object.values(ENCODING_PROFILES),
      encoders,
      resources,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const filter: Record<string, unknown> = { ownerId: req.userId };
    if (typeof req.query.projectId === "string") filter.projectId = req.query.projectId;
    const jobs = await RenderJob.find(filter).sort({ createdAt: -1 }).limit(30).lean();
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const job = await RenderJob.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!job) {
      res.status(404).json({ error: "Render job not found." });
      return;
    }
    res.json({ job });
  } catch (err) {
    next(err);
  }
});

router.post("/start", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = StartRenderSchema.parse(req.body);
    const project = await Project.findOne({ _id: data.projectId, ownerId: req.userId });
    if (!project) {
      res.status(404).json({ error: "Project not found." });
      return;
    }

    // Prevent duplicate concurrent render jobs from accidental repeated clicks
    const existing = await RenderJob.findOne({
      ownerId: req.userId,
      projectId: project._id,
      status: { $in: ["queued", "preparing", "narrating", "composing", "encoding", "verifying"] },
    }).lean();
    if (existing) {
      res.status(200).json({ job: existing, deduplicated: true });
      return;
    }

    const job = await RenderJob.create({
      ownerId: req.userId,
      projectId: project._id,
      status: "queued",
      progress: 0,
      stageMessage: "Queued for optimized rendering...",
      resolution: data.resolution || project.resolution,
      aspectRatio: project.aspectRatio,
      fps: data.fps || project.fps,
      quality: data.quality,
      burnSubtitles: data.burnSubtitles,
      includeMusic: data.includeMusic,
      incrementalEnabled: data.incrementalEnabled,
    });

    setImmediate(() => {
      executeRenderJob(job._id.toString()).catch((err) => {
        console.error("[RenderWorker]", err);
      });
    });

    res.status(202).json({ job });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/cancel", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const job = await RenderJob.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!job) {
      res.status(404).json({ error: "Render job not found." });
      return;
    }
    cancelRenderJob(job._id.toString());
    job.cancelled = true;
    if (job.status === "queued") job.status = "cancelled";
    await job.save();
    res.json({ job });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/retry", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const prev = await RenderJob.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!prev) {
      res.status(404).json({ error: "Render job not found." });
      return;
    }
    const job = await RenderJob.create({
      ownerId: req.userId,
      projectId: prev.projectId,
      status: "queued",
      progress: 0,
      stageMessage: "Re-queued for rendering...",
      resolution: prev.resolution,
      aspectRatio: prev.aspectRatio,
      fps: prev.fps,
      quality: prev.quality,
      burnSubtitles: prev.burnSubtitles,
      includeMusic: prev.includeMusic,
      incrementalEnabled: prev.incrementalEnabled,
    });
    setImmediate(() => {
      executeRenderJob(job._id.toString()).catch((err) => console.error("[RenderRetry]", err));
    });
    res.status(202).json({ job });
  } catch (err) {
    next(err);
  }
});

export default router;
