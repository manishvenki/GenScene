import crypto from "crypto";
import fs from "fs";
import path from "path";
import { storageDir } from "../config/storage";
import { validatePublicUrl } from "../middleware/security";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export interface DownloadedAssetResult {
  sourceUrl: string;
  filename: string;
  localPath: string;
  publicUrl: string; // relative API path served securely
  contentType: string;
  sizeBytes: number;
  cached: boolean;
}

export function getWebsiteAssetCacheDir(): string {
  const dir = path.join(storageDir("assets"), "website-cache");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Safely downloads and caches a public website image with SSRF protection,
 * redirect revalidation, MIME validation, size cap, and SHA-256 deduplication.
 */
export async function downloadAndCacheImage(
  imageUrl: string,
  timeoutMs = 12_000
): Promise<DownloadedAssetResult | null> {
  if (!imageUrl || (!imageUrl.startsWith("http://") && !imageUrl.startsWith("https://"))) {
    return null;
  }

  const hash = crypto.createHash("sha256").update(imageUrl).digest("hex").slice(0, 24);
  const cacheDir = getWebsiteAssetCacheDir();

  // Check if already cached under any allowed image extension
  for (const ext of Object.values(ALLOWED_IMAGE_TYPES)) {
    const existing = path.join(cacheDir, `${hash}${ext}`);
    if (fs.existsSync(existing) && fs.statSync(existing).size > 512) {
      const filename = `${hash}${ext}`;
      return {
        sourceUrl: imageUrl,
        filename,
        localPath: existing,
        publicUrl: `/api/websites/assets/${filename}`,
        contentType: ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg",
        sizeBytes: fs.statSync(existing).size,
        cached: true,
      };
    }
  }

  try {
    let current = imageUrl;
    let resp: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      await validatePublicUrl(current);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const r = await fetch(current, {
          redirect: "manual",
          signal: controller.signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; GenSceneAssetFetcher/1.0)",
            Accept: "image/webp,image/png,image/jpeg,image/*;q=0.8",
          },
        });
        if (r.status >= 300 && r.status < 400) {
          const loc = r.headers.get("location");
          if (!loc) return null;
          current = new URL(loc, current).toString();
          continue;
        }
        resp = r;
        break;
      } finally {
        clearTimeout(timer);
      }
    }

    if (!resp || !resp.ok) return null;
    const rawMime = (resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const ext = ALLOWED_IMAGE_TYPES[rawMime];
    if (!ext) return null;

    const cl = Number(resp.headers.get("content-length") || "0");
    if (cl > MAX_IMAGE_BYTES) return null;

    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.byteLength < 512 || buf.byteLength > MAX_IMAGE_BYTES) return null;

    const filename = `${hash}${ext}`;
    const localPath = path.join(cacheDir, filename);
    fs.writeFileSync(localPath, buf);

    return {
      sourceUrl: imageUrl,
      filename,
      localPath,
      publicUrl: `/api/websites/assets/${filename}`,
      contentType: rawMime,
      sizeBytes: buf.byteLength,
      cached: false,
    };
  } catch {
    return null;
  }
}
