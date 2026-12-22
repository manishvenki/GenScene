import crypto from "crypto";
import fs from "fs";
import path from "path";
import { storageDir } from "../config/storage";

export function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function getSceneCacheDir(): string {
  const dir = path.join(storageDir("renders"), "scene-cache");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getAudioCacheDir(): string {
  const dir = path.join(storageDir("audio"), "cache");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function computeAudioCacheKey(params: {
  text: string;
  provider: string;
  voice: string;
  rate: number;
  pitch: number;
}): string {
  const normalized = JSON.stringify({
    text: params.text.trim().replace(/\s+/g, " "),
    provider: params.provider,
    voice: params.voice,
    rate: Number(params.rate.toFixed(2)),
    pitch: Math.round(params.pitch),
  });
  return sha256(normalized).slice(0, 24);
}

export interface CachedAudioEntry {
  audioPath: string;
  duration: number;
  words: Array<{ word: string; start: number; end: number }>;
}

export function readAudioCache(key: string): CachedAudioEntry | null {
  const metaPath = path.join(getAudioCacheDir(), `${key}.json`);
  const audioPath = path.join(getAudioCacheDir(), `${key}.mp3`);
  if (!fs.existsSync(metaPath) || !fs.existsSync(audioPath)) return null;
  if (fs.statSync(audioPath).size < 256) return null;
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as Omit<CachedAudioEntry, "audioPath">;
    if (!meta.duration || meta.duration <= 0) return null;
    return { audioPath, duration: meta.duration, words: meta.words || [] };
  } catch {
    return null;
  }
}

export function writeAudioCache(key: string, sourceAudioPath: string, duration: number, words: Array<{ word: string; start: number; end: number }>): CachedAudioEntry {
  const dir = getAudioCacheDir();
  const cachedAudio = path.join(dir, `${key}.mp3`);
  const metaPath = path.join(dir, `${key}.json`);
  if (path.resolve(sourceAudioPath) !== path.resolve(cachedAudio)) {
    fs.copyFileSync(sourceAudioPath, cachedAudio);
  }
  fs.writeFileSync(metaPath, JSON.stringify({ duration, words }), "utf-8");
  return { audioPath: cachedAudio, duration, words };
}

export function computeSceneCacheKey(params: {
  scene: Record<string, unknown>;
  cues: Array<Record<string, unknown>>;
  sceneIndex: number;
  totalScenes: number;
  themeId: string;
  width: number;
  height: number;
  fps: number;
  profileId: string;
  crf: number;
  subtitleStyle?: unknown;
  burnSubtitles: boolean;
  cacheVersion?: string;
}): string {
  const canonical = JSON.stringify({
    v: params.cacheVersion || "gs-render-v2",
    sceneIndex: params.sceneIndex,
    totalScenes: params.totalScenes,
    scene: params.scene,
    cues: params.burnSubtitles ? params.cues : [],
    subtitleStyle: params.burnSubtitles ? params.subtitleStyle : null,
    themeId: params.themeId,
    width: params.width,
    height: params.height,
    fps: params.fps,
    profileId: params.profileId,
    crf: params.crf,
  });
  return sha256(canonical).slice(0, 28);
}

export function getCachedSceneSegmentPath(key: string): string {
  return path.join(getSceneCacheDir(), `${key}.mp4`);
}

export function hasValidCachedScene(key: string): boolean {
  const p = getCachedSceneSegmentPath(key);
  try {
    return fs.existsSync(p) && fs.statSync(p).size > 2048;
  } catch {
    return false;
  }
}

/**
 * Bounded concurrency worker pool so parallel scene/audio jobs never overload CPU or APIs.
 */
export async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  return results;
}
