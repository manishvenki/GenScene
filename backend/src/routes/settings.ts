import { Router } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { getDbStatus } from "../config/db";
import { env } from "../config/env";
import { getStorageStats } from "../config/storage";
import { UserSettings } from "../models/UserSettings";
import { aiService } from "../services/aiServiceClient";

const router = Router();

router.get("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    let settings: Record<string, unknown> | null = (await UserSettings.findOne({ ownerId: req.userId }).lean()) as Record<string, unknown> | null;
    if (!settings) {
      const created = await UserSettings.create({ ownerId: req.userId });
      settings = created.toObject() as unknown as Record<string, unknown>;
    }
    let aiHealth: Record<string, unknown> = { status: "offline" };
    try {
      aiHealth = await aiService.health();
    } catch (err) {
      aiHealth = { status: "offline", error: err instanceof Error ? err.message : "unreachable" };
    }

    // Never expose raw API secrets to frontend!
    res.json({
      settings,
      system: {
        database: getDbStatus(),
        storage: getStorageStats(),
        providers: {
          geminiConfigured: Boolean(env.GEMINI_API_KEY),
          geminiModel: env.GEMINI_MODEL,
          groqConfigured: Boolean(env.GROQ_API_KEY),
          groqChatModel: env.GROQ_CHAT_MODEL,
          groqWhisperModel: env.GROQ_WHISPER_MODEL,
          ttsDefaultProvider: env.TTS_PROVIDER,
          googleTtsConfigured: Boolean(env.GOOGLE_TTS_API_KEY || env.TTS_API_KEY),
          elevenLabsConfigured: Boolean(env.ELEVENLABS_API_KEY),
          pexelsConfigured: Boolean(env.PEXELS_API_KEY),
          unsplashConfigured: Boolean(env.UNSPLASH_ACCESS_KEY),
        },
        aiService: aiHealth,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.put("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const allowed = [
      "defaultVoiceProvider", "defaultVoiceId", "defaultLanguage", "defaultResolution",
      "defaultAspectRatio", "defaultFps", "defaultQuality", "defaultTheme", "uiTheme",
      "defaultSubtitleStyle",
    ];
    const updates: Record<string, unknown> = {};
    for (const k of allowed) {
      if (k in req.body) updates[k] = req.body[k];
    }
    const settings = await UserSettings.findOneAndUpdate(
      { ownerId: req.userId },
      { $set: updates },
      { new: true, upsert: true }
    );
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

export default router;
