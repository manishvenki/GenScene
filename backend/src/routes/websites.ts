import fs from "fs";
import path from "path";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { validatePublicUrl } from "../middleware/security";
import { storageDir } from "../config/storage";
import { ExtractedContent } from "../models/ExtractedContent";
import { RenderJob } from "../models/RenderJob";
import { WebsiteScan } from "../models/WebsiteScan";
import { getWebsiteAssetCacheDir } from "../services/assetDownloader";
import { normalizeCrawlUrl } from "../services/crawler";
import {
  cancelWebsiteScan,
  generateIndustryAdaptiveStoryboard,
  runWebsiteScanJob,
} from "../services/websitePipeline";

const router = Router();

const CreateJobSchema = z.object({
  url: z.string().url("Please enter a valid HTTP or HTTPS URL."),
  maxPages: z.number().int().min(1).max(20).default(6),
  maxDepth: z.number().int().min(0).max(3).default(2),
  autoCreateVideo: z.boolean().default(false),
  autoRender: z.boolean().default(false),
  videoObjective: z.string().default("auto"),
  targetDurationSec: z.number().int().min(30).max(360).default(90),
  voiceProvider: z.string().default("edge"),
  voiceId: z.string().default("en-IN-PrabhatNeural"),
  theme: z.string().default("midnight-purple"),
  aspectRatio: z.enum(["16:9", "9:16", "1:1"]).default("16:9"),
});

// Safely serve cached public website assets (product photos, logos, banners) for preview & Remotion
router.get("/assets/:filename", (req, res) => {
  const name = path.basename(req.params.filename);
  if (!/^[a-f0-9]{16,32}\.(jpg|jpeg|png|webp|gif)$/i.test(name)) {
    res.status(400).json({ error: "Invalid asset filename." });
    return;
  }
  const full = path.join(getWebsiteAssetCacheDir(), name);
  if (!fs.existsSync(full)) {
    res.status(404).json({ error: "Cached asset not found." });
    return;
  }
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.sendFile(full);
});

router.get("/screenshots/:filename", (req, res) => {
  const name = path.basename(req.params.filename);
  if (!/^[a-zA-Z0-9_-]{4,48}\.png$/i.test(name)) {
    res.status(400).json({ error: "Invalid screenshot filename." });
    return;
  }
  const full = path.join(storageDir("assets"), "website-shots", name);
  if (!fs.existsSync(full)) {
    res.status(404).json({ error: "Screenshot not found." });
    return;
  }
  res.sendFile(full);
});

router.get("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const scans = await WebsiteScan.find({ ownerId: req.userId }).sort({ createdAt: -1 }).limit(30).lean();
    res.json({ scans });
  } catch (err) {
    next(err);
  }
});

// Start async website crawl + intelligence (+ optional auto storyboard/render) job
router.post("/jobs", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = CreateJobSchema.parse(req.body);
    let parsedUrl: URL;
    try {
      parsedUrl = await validatePublicUrl(data.url);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Invalid or restricted URL." });
      return;
    }

    const normalizedUrl = normalizeCrawlUrl(parsedUrl.toString());

    // Prevent duplicate concurrent jobs for the same user + normalized URL
    const existingActive = await WebsiteScan.findOne({
      ownerId: req.userId,
      normalizedUrl,
      status: { $in: ["queued", "scanning"] },
    }).lean();
    if (existingActive) {
      res.status(200).json({ scan: existingActive, deduplicated: true });
      return;
    }

    const scan = await WebsiteScan.create({
      ownerId: req.userId,
      url: parsedUrl.toString(),
      normalizedUrl,
      domain: parsedUrl.hostname,
      maxPages: data.maxPages,
      maxDepth: data.maxDepth,
      autoCreateVideo: data.autoCreateVideo,
      autoRender: data.autoRender,
      videoObjective: data.videoObjective,
      targetDurationSec: data.targetDurationSec,
      voiceProvider: data.voiceProvider,
      voiceId: data.voiceId,
      theme: data.theme,
      aspectRatio: data.aspectRatio,
      status: "queued",
      stage: "validating",
      stageIndex: 1,
      progress: 2,
      stageMessage: "Queued for website analysis...",
    });

    setImmediate(() => {
      runWebsiteScanJob(scan._id.toString()).catch((err) => {
        console.error("[WebsiteScanJob]", err);
      });
    });

    res.status(202).json({ scan });
  } catch (err) {
    next(err);
  }
});

router.get("/jobs/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const scan = await WebsiteScan.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!scan) {
      res.status(404).json({ error: "Website scan job not found." });
      return;
    }
    let renderJob = null;
    if (scan.renderJobId) {
      renderJob = await RenderJob.findById(scan.renderJobId).lean();
    }
    res.json({ scan, renderJob });
  } catch (err) {
    next(err);
  }
});

router.post("/jobs/:id/cancel", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const scan = await WebsiteScan.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!scan) {
      res.status(404).json({ error: "Website scan job not found." });
      return;
    }
    cancelWebsiteScan(scan._id.toString());
    scan.cancelled = true;
    if (scan.status === "queued") {
      scan.status = "cancelled";
      scan.stage = "cancelled";
      scan.stageMessage = "Scan cancelled by user.";
    }
    await scan.save();
    res.json({ scan });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/retry", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const prev = await WebsiteScan.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!prev) {
      res.status(404).json({ error: "Website scan not found." });
      return;
    }
    const scan = await WebsiteScan.create({
      ownerId: req.userId,
      url: prev.url,
      normalizedUrl: prev.normalizedUrl,
      domain: prev.domain,
      maxPages: prev.maxPages,
      maxDepth: prev.maxDepth,
      autoCreateVideo: prev.autoCreateVideo,
      autoRender: prev.autoRender,
      targetDurationSec: prev.targetDurationSec,
      voiceProvider: prev.voiceProvider,
      voiceId: prev.voiceId,
      theme: prev.theme,
      aspectRatio: prev.aspectRatio,
      status: "queued",
      stage: "validating",
      stageIndex: 1,
      progress: 2,
      stageMessage: "Re-queued for website analysis...",
    });
    setImmediate(() => {
      runWebsiteScanJob(scan._id.toString()).catch((err) => console.error("[WebsiteRetry]", err));
    });
    res.status(202).json({ scan });
  } catch (err) {
    next(err);
  }
});

// Backward-compatible synchronous scan endpoint used by automated clients
router.post("/scan", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      url: z.string().url(),
      maxPages: z.number().int().min(1).max(15).default(6),
      maxDepth: z.number().int().min(0).max(3).default(2),
      summarizeWithAi: z.boolean().default(true),
    });
    const data = schema.parse(req.body);
    let parsedUrl: URL;
    try {
      parsedUrl = await validatePublicUrl(data.url);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "URL validation failed." });
      return;
    }
    const scan = await WebsiteScan.create({
      ownerId: req.userId,
      url: parsedUrl.toString(),
      normalizedUrl: normalizeCrawlUrl(parsedUrl.toString()),
      domain: parsedUrl.hostname,
      maxPages: data.maxPages,
      maxDepth: data.maxDepth,
      autoCreateVideo: false,
      status: "queued",
    });
    await runWebsiteScanJob(scan._id.toString());
    const finalScan = await WebsiteScan.findById(scan._id).lean();
    const extracted = await ExtractedContent.findOne({ websiteScanId: scan._id }).lean();
    res.status(201).json({ scan: finalScan, extracted });
  } catch (err) {
    next(err);
  }
});

router.put("/:id/overview", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      companyName: z.string().optional(),
      companySummary: z.string().optional(),
      overview: z.record(z.string()).optional(),
      services: z.array(z.string()).optional(),
      keyFindings: z.array(z.string()).optional(),
    });
    const data = schema.parse(req.body);
    const updates: Record<string, unknown> = { ...data };
    if (data.overview?.summary && !data.companySummary) {
      updates.companySummary = data.overview.summary;
    }
    const scan = await WebsiteScan.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.userId },
      { $set: updates },
      { new: true }
    );
    if (!scan) {
      res.status(404).json({ error: "Website scan not found." });
      return;
    }
    await ExtractedContent.updateMany(
      { websiteScanId: scan._id, ownerId: req.userId },
      { $set: { editedOverview: scan.companySummary || "" } }
    );
    res.json({ scan });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/generate-video", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      targetDurationSec: z.number().int().min(30).max(360).optional(),
      voiceProvider: z.string().optional(),
      voiceId: z.string().optional(),
      theme: z.string().optional(),
      aspectRatio: z.enum(["16:9", "9:16", "1:1"]).optional(),
      videoObjective: z.string().optional(),
      selectedProductIds: z.array(z.string()).optional(),
      autoRender: z.boolean().default(false),
    });
    const opts = schema.parse(req.body || {});
    const scan = await WebsiteScan.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!scan) {
      res.status(404).json({ error: "Website scan not found." });
      return;
    }
    const result = await generateIndustryAdaptiveStoryboard({
      scan,
      ownerId: req.userId!,
      ...opts,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
