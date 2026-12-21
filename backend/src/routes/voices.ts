import fs from "fs";
import path from "path";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { safeResolveStoragePath, storageDir } from "../config/storage";
import { VoiceConfiguration } from "../models/VoiceConfiguration";
import { aiService } from "../services/aiServiceClient";

const router = Router();

router.get("/providers", requireAuth, async (_req, res, next) => {
  try {
    const data = await aiService.listVoices();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/configs", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const configs = await VoiceConfiguration.find({ ownerId: req.userId }).sort({ createdAt: -1 }).lean();
    res.json({ configs });
  } catch (err) {
    next(err);
  }
});

router.post("/configs", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(1),
      provider: z.enum(["edge", "piper", "google", "elevenlabs"]),
      voiceId: z.string().min(1),
      language: z.string().default("en-IN"),
      accent: z.string().default("Indian"),
      gender: z.string().default("Neutral"),
      style: z.string().default("Professional Corporate"),
      rate: z.number().min(0.5).max(2).default(1.0),
      pitch: z.number().min(-20).max(20).default(0),
      stability: z.number().min(0).max(1).default(0.75),
      isDefault: z.boolean().default(false),
    });
    const data = schema.parse(req.body);
    if (data.isDefault) {
      await VoiceConfiguration.updateMany({ ownerId: req.userId }, { $set: { isDefault: false } });
    }
    const config = await VoiceConfiguration.create({ ...data, ownerId: req.userId });
    res.status(201).json({ config });
  } catch (err) {
    next(err);
  }
});

router.post("/preview", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      text: z.string().min(2).max(500),
      provider: z.enum(["edge", "piper", "google", "elevenlabs"]).default("edge"),
      voice: z.string().min(1),
      rate: z.number().min(0.5).max(2).default(1.0),
      pitch: z.number().min(-20).max(20).default(0),
    });
    const data = schema.parse(req.body);
    const filename = `preview-${req.userId}-${Date.now()}.mp3`;
    const outPath = path.join(storageDir("audio"), "previews", filename);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const tts = await aiService.synthesizeSpeech({
      text: data.text,
      outputPath: outPath,
      provider: data.provider,
      voice: data.voice,
      rate: data.rate,
      pitch: data.pitch,
    });
    const rel = path.relative(storageDir("audio"), tts.audioPath).replace(/\\/g, "/");
    res.json({
      provider: tts.provider,
      voice: tts.voice,
      duration: tts.duration,
      audioUrl: `/api/voices/stream?file=${encodeURIComponent(rel)}`,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/stream", requireAuth, (req, res) => {
  const file = typeof req.query.file === "string" ? req.query.file : "";
  if (!file) {
    res.status(400).json({ error: "Missing file parameter." });
    return;
  }
  try {
    const full = safeResolveStoragePath(path.join("audio", file));
    if (!fs.existsSync(full)) {
      res.status(404).json({ error: "Audio file not found." });
      return;
    }
    res.sendFile(full);
  } catch {
    res.status(403).json({ error: "Forbidden path." });
  }
});

export default router;
