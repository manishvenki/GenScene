import { execFile } from "child_process";
import os from "os";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export type RenderQualityProfile = "fast" | "balanced" | "high" | "draft" | "standard";

export interface NormalizedProfile {
  id: "fast" | "balanced" | "high";
  label: string;
  description: string;
  crf: number;
  x264Preset: "ultrafast" | "superfast" | "veryfast" | "faster" | "fast" | "medium";
  jpegQuality: number;
  imageFormat: "jpeg" | "png";
  audioBitrate: string;
}

export const ENCODING_PROFILES: Record<"fast" | "balanced" | "high", NormalizedProfile> = {
  fast: {
    id: "fast",
    label: "Fast",
    description: "Rapid preview & draft exports (1080p H.264, veryfast, CRF 26)",
    crf: 26,
    x264Preset: "veryfast",
    jpegQuality: 80,
    imageFormat: "jpeg",
    audioBitrate: "128k",
  },
  balanced: {
    id: "balanced",
    label: "Balanced",
    description: "Professional everyday exports (1080p H.264, faster, CRF 22)",
    crf: 22,
    x264Preset: "faster",
    jpegQuality: 88,
    imageFormat: "jpeg",
    audioBitrate: "192k",
  },
  high: {
    id: "high",
    label: "High Quality",
    description: "Final production mastering (1080p H.264, medium, CRF 19)",
    crf: 19,
    x264Preset: "medium",
    jpegQuality: 95,
    imageFormat: "png",
    audioBitrate: "192k",
  },
};

export function normalizeQualityProfile(quality?: string): NormalizedProfile {
  if (quality === "fast" || quality === "draft") return ENCODING_PROFILES.fast;
  if (quality === "high") return ENCODING_PROFILES.high;
  return ENCODING_PROFILES.balanced;
}

export interface SystemRenderResources {
  cpuModel: string;
  logicalCores: number;
  totalRamGb: number;
  freeRamGb: number;
  recommendedConcurrency: number;
  audioConcurrency: number;
  ffmpegThreads: number;
}

export function detectSystemResources(): SystemRenderResources {
  const cpus = os.cpus();
  const logicalCores = Math.max(1, cpus.length);
  const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(2));
  const freeRamGb = Number((os.freemem() / 1024 ** 3).toFixed(2));

  // Safe Chromium concurrency tailored to actual RAM & CPU so we never OOM on 8GB machines
  let recommendedConcurrency = 1;
  if (freeRamGb >= 4 && logicalCores >= 6) {
    recommendedConcurrency = Math.min(4, Math.floor(logicalCores / 2));
  } else if (freeRamGb >= 1.8 && logicalCores >= 4) {
    recommendedConcurrency = 2;
  } else {
    recommendedConcurrency = 1;
  }

  return {
    cpuModel: cpus[0]?.model || "Unknown CPU",
    logicalCores,
    totalRamGb,
    freeRamGb,
    recommendedConcurrency,
    audioConcurrency: Math.min(3, Math.max(1, logicalCores >= 4 ? 2 : 1)),
    ffmpegThreads: Math.max(1, Math.min(logicalCores, 4)),
  };
}

export interface EncoderDetectionResult {
  preferred: "h264_nvenc" | "h264_qsv" | "h264_amf" | "libx264";
  available: string[];
  hardwareAccelerated: boolean;
  checkedAt: string;
}

let cachedEncoderResult: EncoderDetectionResult | null = null;

async function probeEncoder(encoder: string): Promise<boolean> {
  try {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=#090B16:s=320x180:d=0.4:r=24",
        "-c:v",
        encoder,
        "-f",
        "null",
        "-",
      ],
      { timeout: 10_000 }
    );
    return true;
  } catch {
    return false;
  }
}

export async function detectHardwareEncoders(forceRefresh = false): Promise<EncoderDetectionResult> {
  if (cachedEncoderResult && !forceRefresh) return cachedEncoderResult;

  const candidates = ["h264_nvenc", "h264_qsv", "h264_amf", "libx264"] as const;
  const available: string[] = [];
  for (const enc of candidates) {
    if (await probeEncoder(enc)) {
      available.push(enc);
    }
  }

  // Remotion emits libx264 directly; hardware encoders are used for optional FFmpeg re-encodes
  const hwOrder: Array<"h264_nvenc" | "h264_qsv" | "h264_amf"> = ["h264_nvenc", "h264_qsv", "h264_amf"];
  const foundHw = hwOrder.find((h) => available.includes(h));

  cachedEncoderResult = {
    preferred: foundHw || "libx264",
    available: available.length ? available : ["libx264"],
    hardwareAccelerated: Boolean(foundHw),
    checkedAt: new Date().toISOString(),
  };
  return cachedEncoderResult;
}
