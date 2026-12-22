import fs from "fs";
import path from "path";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { Project } from "../models/Project";
import { Scene } from "../models/Scene";
import { storageDir } from "../config/storage";
import { aiService } from "../services/aiServiceClient";

const router = Router();

router.get("/project/:projectId", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const scenes = await Scene.find({ projectId: req.params.projectId, ownerId: req.userId }).sort({ order: 1 }).lean();
    res.json({ scenes });
  } catch (err) {
    next(err);
  }
});

router.post("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      projectId: z.string(),
      title: z.string().min(1),
      subtitle: z.string().optional(),
      layout: z.string().default("title-bullets"),
      bullets: z.array(z.string()).default([]),
      narration: z.string().min(1),
      badge: z.string().optional(),
      transition: z.string().default("fade"),
      animation: z.string().default("fade-up"),
      durationSec: z.number().min(2).max(180).default(10),
    });
    const data = schema.parse(req.body);
    const project = await Project.findOne({ _id: data.projectId, ownerId: req.userId });
    if (!project) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    const maxScene = await Scene.findOne({ projectId: project._id }).sort({ order: -1 });
    const scene = await Scene.create({
      ...data,
      ownerId: req.userId,
      order: (maxScene?.order || 0) + 1,
    });
    res.status(201).json({ scene });
  } catch (err) {
    next(err);
  }
});

router.put("/reorder", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      projectId: z.string(),
      orderedIds: z.array(z.string()).min(1),
    });
    const { projectId, orderedIds } = schema.parse(req.body);
    await Promise.all(
      orderedIds.map((id, idx) =>
        Scene.findOneAndUpdate({ _id: id, projectId, ownerId: req.userId }, { $set: { order: idx + 1 } })
      )
    );
    const scenes = await Scene.find({ projectId, ownerId: req.userId }).sort({ order: 1 }).lean();
    res.json({ scenes });
  } catch (err) {
    next(err);
  }
});

router.put("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const allowed = [
      "title", "subtitle", "layout", "bullets", "narration", "visualDescription",
      "badge", "lowerThird", "logoText", "transition", "animation", "durationSec",
      "accentColor", "backgroundColor", "textColor", "backgroundImagePath",
      "chartData", "processSteps", "checklistItems", "warningText",
      "imageUrl", "productMeta",
      "volume", "fadeInSec", "fadeOutSec", "trimStartSec", "trimEndSec",
    ];
    const updates: Record<string, unknown> = {};
    for (const k of allowed) {
      if (k in req.body) updates[k] = req.body[k];
    }
    const existing = await Scene.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!existing) {
      res.status(404).json({ error: "Scene not found." });
      return;
    }
    // Invalidate cached TTS audio if narration changed
    if (typeof updates.narration === "string" && updates.narration.trim() !== existing.narration.trim()) {
      updates.audioPath = "";
      updates.audioDurationSec = 0;
      updates.wordTimestamps = [];
    }
    const scene = await Scene.findByIdAndUpdate(existing._id, { $set: updates }, { new: true });
    res.json({ scene });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/duplicate", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const orig = await Scene.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!orig) {
      res.status(404).json({ error: "Scene not found." });
      return;
    }
    const maxScene = await Scene.findOne({ projectId: orig.projectId }).sort({ order: -1 });
    const { _id, createdAt, updatedAt, ...rest } = orig;
    const copy = await Scene.create({
      ...rest,
      title: `${orig.title} (Copy)`,
      order: (maxScene?.order || orig.order) + 1,
      audioPath: "",
      audioDurationSec: 0,
      wordTimestamps: [],
    });
    res.status(201).json({ scene: copy });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/split", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const orig = await Scene.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!orig) {
      res.status(404).json({ error: "Scene not found." });
      return;
    }
    const sentences = orig.narration.split(/(?<=[.!?])\s+/).filter(Boolean);
    const mid = Math.max(1, Math.floor(sentences.length / 2));
    const part1 = sentences.slice(0, mid).join(" ") || orig.narration;
    const part2 = sentences.slice(mid).join(" ") || orig.narration;

    orig.narration = part1;
    orig.durationSec = Math.max(4, Math.round(orig.durationSec / 2));
    orig.audioPath = "";
    orig.audioDurationSec = 0;
    orig.wordTimestamps = [];
    await orig.save();

    // Shift subsequent scenes down by 1
    await Scene.updateMany(
      { projectId: orig.projectId, ownerId: req.userId, order: { $gt: orig.order } },
      { $inc: { order: 1 } }
    );

    const second = await Scene.create({
      ownerId: req.userId,
      projectId: orig.projectId,
      storyboardId: orig.storyboardId,
      order: orig.order + 1,
      title: `${orig.title} (Part 2)`,
      subtitle: orig.subtitle,
      layout: orig.layout,
      bullets: orig.bullets.slice(Math.ceil(orig.bullets.length / 2)),
      narration: part2,
      badge: orig.badge,
      transition: orig.transition,
      animation: orig.animation,
      durationSec: orig.durationSec,
    });

    res.status(201).json({ scenes: [orig, second] });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/regenerate", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const scene = await Scene.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!scene) {
      res.status(404).json({ error: "Scene not found." });
      return;
    }
    const instruction = String(req.body.instruction || "Refine and improve clarity while keeping facts accurate.");
    const prompt = `Regenerate this single video scene JSON according to the instruction.
INSTRUCTION: ${instruction}
CURRENT SCENE:
${JSON.stringify({
  title: scene.title,
  subtitle: scene.subtitle,
  layout: scene.layout,
  bullets: scene.bullets,
  narration: scene.narration,
  badge: scene.badge,
})}
Return ONLY valid JSON with keys: title, subtitle, layout, bullets, narration, badge.`;

    const aiRes = await aiService.generateGemini({
      prompt,
      systemInstruction: "You refine video scenes. Keep output factual, crisp, and valid JSON only.",
      expectJson: true,
    });
    const obj = (aiRes.json || {}) as Record<string, unknown>;
    if (obj.title) scene.title = String(obj.title);
    if (obj.subtitle !== undefined) scene.subtitle = String(obj.subtitle);
    if (Array.isArray(obj.bullets)) scene.bullets = obj.bullets.map(String);
    if (obj.narration) {
      scene.narration = String(obj.narration);
      scene.audioPath = "";
      scene.audioDurationSec = 0;
      scene.wordTimestamps = [];
    }
    if (obj.badge !== undefined) scene.badge = String(obj.badge);
    await scene.save();

    res.json({ scene });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/synthesize", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const scene = await Scene.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!scene) {
      res.status(404).json({ error: "Scene not found." });
      return;
    }
    const project = await Project.findById(scene.projectId);
    const outAudio = path.join(storageDir("audio"), scene.projectId.toString(), `scene-${scene.order}-${Date.now()}.mp3`);
    fs.mkdirSync(path.dirname(outAudio), { recursive: true });
    const tts = await aiService.synthesizeSpeech({
      text: scene.narration,
      outputPath: outAudio,
      provider: req.body.provider || project?.voiceProvider || "edge",
      voice: req.body.voice || project?.voiceId || "en-IN-PrabhatNeural",
      rate: req.body.rate ?? project?.voiceRate ?? 1.0,
      pitch: req.body.pitch ?? project?.voicePitch ?? 0,
    });
    scene.audioPath = tts.audioPath;
    scene.audioDurationSec = tts.duration;
    scene.wordTimestamps = tts.words;
    scene.durationSec = Math.max(4, Number((tts.duration + 0.9).toFixed(2)));
    await scene.save();
    res.json({ scene, audioUrl: `/api/voices/audio/${path.relative(storageDir("audio"), tts.audioPath).replace(/\\/g, "/")}` });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const scene = await Scene.findOneAndDelete({ _id: req.params.id, ownerId: req.userId });
    if (!scene) {
      res.status(404).json({ error: "Scene not found." });
      return;
    }
    const remaining = await Scene.find({ projectId: scene.projectId }).sort({ order: 1 });
    await Promise.all(remaining.map((s, idx) => Scene.findByIdAndUpdate(s._id, { order: idx + 1 })));
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
