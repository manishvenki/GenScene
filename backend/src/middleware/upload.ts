import crypto from "crypto";
import path from "path";
import multer from "multer";
import { env } from "../config/env";
import { storageDir } from "../config/storage";

const ALLOWED_EXTENSIONS = new Set([
  ".pdf", ".docx", ".xlsx", ".xls", ".csv", ".pptx", ".txt", ".md",
  ".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif",
  ".mp3", ".wav", ".m4a", ".ogg", ".flac",
  ".mp4", ".webm", ".mov",
]);

const ALLOWED_MIME_PREFIXES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "text/csv",
  "text/plain",
  "text/markdown",
  "application/octet-stream",
  "image/",
  "audio/",
  "video/",
];

function sanitizeFilename(name: string): string {
  const ext = path.extname(name).toLowerCase();
  const base = path.basename(name, ext).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 50);
  const rand = crypto.randomBytes(6).toString("hex");
  return `${Date.now()}-${rand}-${base || "file"}${ext}`;
}

export function createUploader(subdir: "uploads" | "assets") {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, storageDir(subdir)),
      filename: (_req, file, cb) => cb(null, sanitizeFilename(file.originalname)),
    }),
    limits: {
      fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
      files: 10,
    },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const mimeOk = ALLOWED_MIME_PREFIXES.some((p) => file.mimetype.toLowerCase().startsWith(p));
      if (!ALLOWED_EXTENSIONS.has(ext) || !mimeOk) {
        cb(new Error(`File type not allowed: ${ext} (${file.mimetype})`));
        return;
      }
      cb(null, true);
    },
  });
}

export const documentUpload = createUploader("uploads");
export const assetUpload = createUploader("assets");
