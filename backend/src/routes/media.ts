import fs from "fs";
import path from "path";
import { Router } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { assetUpload } from "../middleware/upload";
import { safeResolveStoragePath } from "../config/storage";
import { MediaAsset } from "../models/MediaAsset";

const router = Router();

function detectAssetType(mime: string, ext: string): "image" | "video" | "audio" | "logo" | "document" {
  if (mime.startsWith("image/") || [".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif"].includes(ext)) return "image";
  if (mime.startsWith("video/") || [".mp4", ".webm", ".mov"].includes(ext)) return "video";
  if (mime.startsWith("audio/") || [".mp3", ".wav", ".m4a", ".ogg", ".flac"].includes(ext)) return "audio";
  return "document";
}

router.get("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const filter: Record<string, unknown> = { ownerId: req.userId };
    if (typeof req.query.folder === "string" && req.query.folder !== "all") filter.folder = req.query.folder;
    if (typeof req.query.type === "string" && req.query.type !== "all") filter.assetType = req.query.type;
    const assets = await MediaAsset.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ assets });
  } catch (err) {
    next(err);
  }
});

router.post("/upload", requireAuth, assetUpload.array("files", 10), async (req: AuthRequest, res, next) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    if (!files.length) {
      res.status(400).json({ error: "No files uploaded." });
      return;
    }
    const folder = typeof req.body.folder === "string" && req.body.folder.trim() ? req.body.folder.trim() : "General";
    const usageRights = typeof req.body.usageRights === "string" ? req.body.usageRights : "User uploaded / verified rights";
    const created = [];
    for (const f of files) {
      const ext = path.extname(f.originalname).toLowerCase();
      const assetType = req.body.isLogo === "true" ? "logo" : detectAssetType(f.mimetype, ext);
      const asset = await MediaAsset.create({
        ownerId: req.userId,
        projectId: req.body.projectId || undefined,
        name: f.originalname,
        folder,
        assetType,
        mimeType: f.mimetype,
        sizeBytes: f.size,
        storagePath: f.path,
        usageRights,
      });
      created.push(asset);
    }
    res.status(201).json({ assets: created });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/file", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const asset = await MediaAsset.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!asset) {
      res.status(404).json({ error: "Asset not found." });
      return;
    }
    const full = safeResolveStoragePath(asset.storagePath);
    if (!fs.existsSync(full)) {
      res.status(404).json({ error: "File missing on disk." });
      return;
    }
    res.sendFile(full);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const asset = await MediaAsset.findOneAndDelete({ _id: req.params.id, ownerId: req.userId });
    if (!asset) {
      res.status(404).json({ error: "Asset not found." });
      return;
    }
    if (asset.storagePath && fs.existsSync(asset.storagePath)) {
      fs.unlinkSync(asset.storagePath);
    }
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
