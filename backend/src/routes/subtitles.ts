import fs from "fs";
import path from "path";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { assetUpload } from "../middleware/upload";
import { storageDir } from "../config/storage";
import { Project } from "../models/Project";
import { Subtitle } from "../models/Subtitle";
import { aiService } from "../services/aiServiceClient";
import { buildCuesFromWords, writeSubtitleFiles } from "../services/subtitle";

const router = Router();

router.get("/project/:projectId", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const subtitle = await Subtitle.findOne({ projectId: req.params.projectId, ownerId: req.userId }).lean();
    res.json({ subtitle });
  } catch (err) {
    next(err);
  }
});

router.put("/project/:projectId", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      language: z.string().default("en"),
      cues: z.array(
        z.object({
          id: z.number(),
          start: z.number().min(0),
          end: z.number().min(0),
          text: z.string(),
          words: z.array(z.object({ word: z.string(), start: z.number(), end: z.number() })).optional(),
        })
      ),
    });
    const data = schema.parse(req.body);
    const project = await Project.findOne({ _id: req.params.projectId, ownerId: req.userId });
    if (!project) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    const subDir = path.join(storageDir("subtitles"), project._id.toString());
    const { srtPath, vttPath } = writeSubtitleFiles(subDir, `manual-${Date.now()}`, data.cues);
    const subtitle = await Subtitle.findOneAndUpdate(
      { projectId: project._id },
      {
        ownerId: req.userId,
        projectId: project._id,
        language: data.language,
        source: "manual",
        cues: data.cues,
        srtPath,
        vttPath,
      },
      { upsert: true, new: true }
    );
    res.json({ subtitle });
  } catch (err) {
    next(err);
  }
});

// Transcribe uploaded audio/video with Groq Whisper or local Faster-Whisper
router.post("/transcribe", requireAuth, assetUpload.single("file"), async (req: AuthRequest, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "Please upload an audio or video file." });
      return;
    }
    const engine = req.body.engine === "whisper" ? "whisper" : "groq";
    const language = typeof req.body.language === "string" ? req.body.language : undefined;
    const result =
      engine === "whisper"
        ? await aiService.transcribeWhisper({ audioPath: file.path, language })
        : await aiService.transcribeGroq({ audioPath: file.path, language });

    const cues = buildCuesFromWords(result.words || [], 9, 58);
    const projectId = typeof req.body.projectId === "string" && req.body.projectId ? req.body.projectId : undefined;
    const subDir = path.join(storageDir("subtitles"), projectId || "transcriptions");
    const { srtPath, vttPath } = writeSubtitleFiles(subDir, `transcript-${Date.now()}`, cues);

    let saved = null;
    if (projectId) {
      saved = await Subtitle.findOneAndUpdate(
        { projectId },
        {
          ownerId: req.userId,
          projectId,
          language: result.language || "en",
          source: engine === "whisper" ? "whisper" : "groq-whisper",
          cues,
          srtPath,
          vttPath,
        },
        { upsert: true, new: true }
      );
    }

    res.json({ result, cues, srtPath, vttPath, subtitle: saved });
  } catch (err) {
    next(err);
  }
});

router.get("/download/:id/:format", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const sub = await Subtitle.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!sub) {
      res.status(404).json({ error: "Subtitle record not found." });
      return;
    }
    const fmt = req.params.format === "vtt" ? "vtt" : "srt";
    const target = fmt === "vtt" ? sub.vttPath : sub.srtPath;
    if (!target || !fs.existsSync(target)) {
      res.status(404).json({ error: `${fmt.toUpperCase()} file not available.` });
      return;
    }
    res.download(target, `genscene-subtitles.${fmt}`);
  } catch (err) {
    next(err);
  }
});

export default router;
