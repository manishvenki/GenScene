import fs from "fs";
import path from "path";
import { env } from "./env";

export const STORAGE_SUBDIRS = [
  "uploads",
  "assets",
  "audio",
  "subtitles",
  "projects",
  "renders",
  "exports",
] as const;

export type StorageSubdir = (typeof STORAGE_SUBDIRS)[number];

export function ensureStorageDirs(): void {
  fs.mkdirSync(env.STORAGE_ROOT, { recursive: true });
  for (const sub of STORAGE_SUBDIRS) {
    fs.mkdirSync(path.join(env.STORAGE_ROOT, sub), { recursive: true });
  }
}

export function storageDir(sub: StorageSubdir): string {
  const p = path.join(env.STORAGE_ROOT, sub);
  fs.mkdirSync(p, { recursive: true });
  return p;
}

/**
 * Safely resolve a file path inside STORAGE_ROOT and prevent directory traversal.
 */
export function safeResolveStoragePath(relativeOrAbs: string): string {
  const root = path.resolve(env.STORAGE_ROOT);
  const resolved = path.isAbsolute(relativeOrAbs)
    ? path.resolve(relativeOrAbs)
    : path.resolve(root, relativeOrAbs);

  const normalizedRoot = root.endsWith(path.sep) ? root : root + path.sep;
  if (resolved !== root && !resolved.startsWith(normalizedRoot)) {
    throw new Error("Forbidden storage path traversal detected.");
  }
  return resolved;
}

export function getStorageRelativePath(absPath: string): string {
  return path.relative(path.resolve(env.STORAGE_ROOT), path.resolve(absPath)).replace(/\\/g, "/");
}

export function getDirectorySizeBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    try {
      if (entry.isDirectory()) {
        total += getDirectorySizeBytes(full);
      } else {
        total += fs.statSync(full).size;
      }
    } catch {
      // Ignore unreadable files
    }
  }
  return total;
}

export function getStorageStats() {
  const breakdown: Record<string, number> = {};
  let totalBytes = 0;
  for (const sub of STORAGE_SUBDIRS) {
    const bytes = getDirectorySizeBytes(path.join(env.STORAGE_ROOT, sub));
    breakdown[sub] = bytes;
    totalBytes += bytes;
  }
  return { totalBytes, breakdown };
}
