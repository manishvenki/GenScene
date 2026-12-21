import { Router } from "express";
import { z } from "zod";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { ExtractedContent } from "../models/ExtractedContent";
import { Project } from "../models/Project";
import { RenderJob } from "../models/RenderJob";
import { Scene } from "../models/Scene";
import { Storyboard } from "../models/Storyboard";
import { Subtitle } from "../models/Subtitle";
import { VideoScript } from "../models/VideoScript";

const router = Router();

const CreateProjectSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  projectType: z.enum(["corporate", "website", "document", "ai_generator", "presentation", "sop", "editor"]).default("ai_generator"),
  category: z.string().optional(),
  aspectRatio: z.enum(["16:9", "9:16", "1:1"]).default("16:9"),
  resolution: z.enum(["1920x1080", "1080x1920", "1080x1080"]).default("1920x1080"),
  fps: z.union([z.literal(24), z.literal(25), z.literal(30)]).default(30),
  durationTargetSec: z.number().min(10).max(1800).default(120),
  language: z.string().default("en-IN"),
  tone: z.string().optional(),
  audience: z.string().optional(),
  theme: z.string().default("midnight-purple"),
  voiceProvider: z.string().default("edge"),
  voiceId: z.string().default("en-IN-PrabhatNeural"),
  voiceRate: z.number().min(0.5).max(2).default(1.0),
  voicePitch: z.number().min(-20).max(20).default(0),
  musicEnabled: z.boolean().default(true),
  musicVolume: z.number().min(0).max(1).default(0.14),
  subtitleEnabled: z.boolean().default(true),
  disclaimer: z.string().optional(),
  sourceIds: z.array(z.string()).optional(),
  websiteScanId: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

router.get("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const filter: Record<string, unknown> = { ownerId: req.userId };
    if (typeof req.query.status === "string" && req.query.status !== "all") {
      filter.status = req.query.status;
    }
    if (typeof req.query.type === "string" && req.query.type !== "all") {
      filter.projectType = req.query.type;
    }
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      filter.title = { $regex: req.query.search.trim(), $options: "i" };
    }
    const projects = await Project.find(filter).sort({ updatedAt: -1 }).lean();
    res.json({ projects });
  } catch (err) {
    next(err);
  }
});

router.post("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = CreateProjectSchema.parse(req.body);
    const project = await Project.create({
      ...data,
      ownerId: req.userId,
      status: "Draft",
    });
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!project) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    const [scenes, script, storyboard, subtitle, renderJobs, extracted] = await Promise.all([
      Scene.find({ projectId: project._id }).sort({ order: 1 }).lean(),
      VideoScript.findOne({ projectId: project._id }).sort({ version: -1 }).lean(),
      Storyboard.findOne({ projectId: project._id }).sort({ version: -1 }).lean(),
      Subtitle.findOne({ projectId: project._id }).lean(),
      RenderJob.find({ projectId: project._id }).sort({ createdAt: -1 }).limit(10).lean(),
      ExtractedContent.find({ projectId: project._id }).sort({ createdAt: -1 }).lean(),
    ]);
    res.json({ project, scenes, script, storyboard, subtitle, renderJobs, extracted });
  } catch (err) {
    next(err);
  }
});

router.put("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const allowed = [
      "title", "description", "category", "aspectRatio", "resolution", "fps",
      "durationTargetSec", "language", "tone", "audience", "theme",
      "musicEnabled", "musicVolume", "voiceProvider", "voiceId", "voiceRate", "voicePitch",
      "subtitleEnabled", "subtitleStyle", "tags", "disclaimer", "sourceIds", "websiteScanId",
    ];
    const updates: Record<string, unknown> = {};
    for (const k of allowed) {
      if (k in req.body) updates[k] = req.body[k];
    }
    const project = await Project.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.userId },
      { $set: updates },
      { new: true }
    );
    if (!project) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const project = await Project.findOneAndDelete({ _id: req.params.id, ownerId: req.userId });
    if (!project) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    await Promise.all([
      Scene.deleteMany({ projectId: project._id }),
      VideoScript.deleteMany({ projectId: project._id }),
      Storyboard.deleteMany({ projectId: project._id }),
      Subtitle.deleteMany({ projectId: project._id }),
      RenderJob.deleteMany({ projectId: project._id }),
    ]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
