import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AiServiceHttpError } from "../services/aiServiceClient";

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

function cleanUpstreamMessage(raw: string): string {
  // Never dump nested raw Google/Groq JSON strings to end users
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { error?: { message?: string }; message?: string };
      const inner = parsed.error?.message || parsed.message;
      if (inner) return inner.trim();
    } catch {
      // fall through to raw cleanup
    }
  }
  return raw.trim();
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Please check your input fields and try again.",
      code: "VALIDATION_ERROR",
      details: err.flatten().fieldErrors,
    });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: cleanUpstreamMessage(err.message) });
    return;
  }
  if (err instanceof AiServiceHttpError) {
    const cleaned = cleanUpstreamMessage(err.message);
    const isBusy = err.statusCode === 503 || err.statusCode === 429 || err.statusCode === 502 || err.statusCode === 504;
    const status = err.statusCode === 429 ? 429 : isBusy ? 503 : err.statusCode;
    res.status(status).json({
      error: cleaned || "Our AI service is temporarily busy. Please try again in a moment.",
      code: err.statusCode === 429 ? "RATE_LIMITED" : isBusy ? "AI_SERVICE_BUSY" : "AI_SERVICE_ERROR",
      retryable: isBusy,
    });
    return;
  }
  if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "LIMIT_FILE_SIZE") {
    res.status(413).json({ error: "Uploaded file exceeds the maximum allowed size.", code: "FILE_TOO_LARGE" });
    return;
  }
  const message = err instanceof Error ? cleanUpstreamMessage(err.message) : "Something went wrong. Please try again.";
  const isUpstreamBusy = /503|UNAVAILABLE|high demand|overloaded/i.test(message);
  console.error("[API Error]", err);
  res.status(isUpstreamBusy ? 503 : 500).json({
    error: isUpstreamBusy
      ? "Our AI provider is temporarily experiencing high demand. Please try again in a moment."
      : message,
    code: isUpstreamBusy ? "AI_SERVICE_BUSY" : "INTERNAL_ERROR",
    retryable: isUpstreamBusy,
  });
}
