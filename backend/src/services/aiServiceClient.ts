import { env } from "../config/env";

interface RequestOptions {
  timeoutMs?: number;
}

export class AiServiceHttpError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function callAiService<T>(
  endpoint: string,
  method: "GET" | "POST" = "POST",
  body?: unknown,
  opts: RequestOptions = {}
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 90_000);
  try {
    const res = await fetch(`${env.AI_SERVICE_URL}${endpoint}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { detail: text };
    }
    if (!res.ok) {
      const msg = String(json.detail || json.error || `AI service error (${res.status})`);
      throw new AiServiceHttpError(msg, res.status >= 400 && res.status < 600 ? res.status : 502);
    }
    return json as T;
  } finally {
    clearTimeout(timeout);
  }
}

export interface AiGenerateResult {
  provider: string;
  model: string;
  text: string;
  json: unknown;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface TtsSynthesizeResult {
  provider: string;
  voice: string;
  audioPath: string;
  duration: number;
  words: Array<{ word: string; start: number; end: number }>;
}

export interface TranscribeResult {
  provider: string;
  model: string;
  language: string;
  duration: number;
  text: string;
  segments: Array<{ id: number; start: number; end: number; text: string }>;
  words: Array<{ word: string; start: number; end: number }>;
}

export const aiService = {
  health: () => callAiService<Record<string, unknown>>("/health", "GET", undefined, { timeoutMs: 8000 }),

  extractDocument: (filePath: string) =>
    callAiService<Record<string, unknown>>("/documents/extract", "POST", { filePath }, { timeoutMs: 60_000 }),

  generateGemini: (params: {
    prompt: string;
    systemInstruction?: string;
    expectJson?: boolean;
    temperature?: number;
    maxTokens?: number;
  }) => callAiService<AiGenerateResult>("/ai/gemini/generate", "POST", params, { timeoutMs: 90_000 }),

  generateGroq: (params: {
    prompt: string;
    systemInstruction?: string;
    expectJson?: boolean;
    temperature?: number;
    maxTokens?: number;
  }) => callAiService<AiGenerateResult>("/ai/groq/generate", "POST", params, { timeoutMs: 60_000 }),

  listVoices: () =>
    callAiService<{
      providers: Array<{ id: string; name: string; available: boolean; reason: string }>;
      voices: Array<{ id: string; provider: string; name: string; gender: string; accent: string; language: string; style: string }>;
    }>("/tts/voices", "GET", undefined, { timeoutMs: 10_000 }),

  synthesizeSpeech: (params: {
    text: string;
    outputPath: string;
    provider: string;
    voice: string;
    rate?: number;
    pitch?: number;
  }) => callAiService<TtsSynthesizeResult>("/tts/synthesize", "POST", params, { timeoutMs: 90_000 }),

  transcribeGroq: (params: { audioPath: string; language?: string; model?: string }) =>
    callAiService<TranscribeResult>("/transcribe/groq", "POST", params, { timeoutMs: 120_000 }),

  transcribeWhisper: (params: { audioPath: string; language?: string; model?: string }) =>
    callAiService<TranscribeResult>("/transcribe/whisper", "POST", params, { timeoutMs: 180_000 }),

  extractWebsiteBrowser: (params: {
    url: string;
    timeoutMs?: number;
    maxScrolls?: number;
    clickLoadMore?: boolean;
    captureScreenshot?: boolean;
    screenshotName?: string;
  }) =>
    callAiService<Record<string, unknown>>("/websites/extract-browser", "POST", params, {
      timeoutMs: (params.timeoutMs ?? 30_000) + 25_000,
    }),
};
