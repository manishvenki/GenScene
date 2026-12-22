import path from "path";
import dotenv from "dotenv";
import { z } from "zod";

const ROOT_DIR = path.resolve(__dirname, "../../..");
dotenv.config({ path: path.join(ROOT_DIR, ".env") });
dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  BACKEND_PORT: z.coerce.number().int().positive().optional(),
  API_PORT: z.coerce.number().int().positive().default(5055),
  FRONTEND_PORT: z.coerce.number().int().positive().default(5175),
  FRONTEND_URL: z.string().default("http://localhost:5175"),
  AI_SERVICE_PORT: z.coerce.number().int().positive().default(8055),
  AI_SERVICE_URL: z.string().url().default("http://localhost:8055"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  STORAGE_PATH: z.string().default("./storage"),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().int().positive().default(100),
  GEMINI_API_KEY: z.string().default(""),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GROQ_API_KEY: z.string().default(""),
  GROQ_CHAT_MODEL: z.string().default("openai/gpt-oss-20b"),
  GROQ_WHISPER_MODEL: z.string().default("whisper-large-v3-turbo"),
  TTS_PROVIDER: z.enum(["edge", "piper", "google", "elevenlabs"]).default("edge"),
  GOOGLE_TTS_API_KEY: z.string().default(""),
  ELEVENLABS_API_KEY: z.string().default(""),
  TTS_API_KEY: z.string().default(""),
  PIPER_VOICE_MODEL_PATH: z.string().default("./models/en_US-lessac-medium.onnx"),
  PEXELS_API_KEY: z.string().default(""),
  UNSPLASH_ACCESS_KEY: z.string().default(""),
  CRAWLER_MAX_PAGES: z.coerce.number().int().min(1).max(30).default(8),
  CRAWLER_MAX_DEPTH: z.coerce.number().int().min(0).max(4).default(2),
  CRAWLER_TIMEOUT_MS: z.coerce.number().int().min(2000).max(60000).default(15000),
  CRAWLER_USER_AGENT: z.string().default("GenSceneBot/1.0 (+https://genscene.local)"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  API_PORT: parsed.data.BACKEND_PORT ?? parsed.data.API_PORT,
  ROOT_DIR,
  STORAGE_ROOT: path.isAbsolute(parsed.data.STORAGE_PATH)
    ? parsed.data.STORAGE_PATH
    : path.resolve(ROOT_DIR, parsed.data.STORAGE_PATH),
};
