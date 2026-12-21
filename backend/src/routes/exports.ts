import fs from "fs";
import path from "path";
import archiver from "archiver";
import { Router } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { safeResolveStoragePath } from "../config/storage";
import { Export } from "../models/Export";
import { RenderJob } from "../models/RenderJob";
import { executeRenderJob } from "../services/renderPipeline";

const router = Router();

router.get("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const exportsList = await Export.find({ ownerId: req.userId }).sort({ createdAt: -1 }).lean();
    res.json({ exports: exportsList });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/stream", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const exp = await Export.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!exp) {
      res.status(404).json({ error: "Export not found." });
      return;
    }
    const full = safeResolveStoragePath(exp.mp4Path);
    if (!fs.existsSync(full)) {
      res.status(404).json({ error: "Export MP4 missing on disk." });
      return;
    }
    const stat = fs.statSync(full);
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunksize = end - start + 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunksize,
        "Content-Type": "video/mp4",
      });
      fs.createReadStream(full, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { "Content-Length": stat.size, "Content-Type": "video/mp4" });
      fs.createReadStream(full).pipe(res);
    }
  } catch (err) {
    next(err);
  }
});

router.get("/:id/thumbnail", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const exp = await Export.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!exp?.thumbnailPath) {
      res.status(404).json({ error: "Thumbnail not found." });
      return;
    }
    const full = safeResolveStoragePath(exp.thumbnailPath);
    if (!fs.existsSync(full)) {
      res.status(404).json({ error: "Thumbnail file missing." });
      return;
    }
    res.sendFile(full);
  } catch (err) {
    next(err);
  }
});

router.get("/:id/download/:type", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const exp = await Export.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!exp) {
      res.status(404).json({ error: "Export not found." });
      return;
    }
    const type = req.params.type;
    const safeName = exp.projectTitle.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 48) || "genscene";

    if (type === "mp4") {
      const full = safeResolveStoragePath(exp.mp4Path);
      if (!fs.existsSync(full)) {
        res.status(404).json({ error: "MP4 file missing." });
        return;
      }
      res.download(full, `${safeName}.mp4`);
      return;
    }
    if (type === "srt" || type === "vtt") {
      const p = type === "srt" ? exp.srtPath : exp.vttPath;
      if (!p) {
        res.status(404).json({ error: `${type.toUpperCase()} not available.` });
        return;
      }
      const full = safeResolveStoragePath(p);
      if (!fs.existsSync(full)) {
        res.status(404).json({ error: `${type.toUpperCase()} file missing.` });
        return;
      }
      res.download(full, `${safeName}.${type}`);
      return;
    }
    if (type === "bundle") {
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${safeName}-bundle.zip"`);
      const archive = archiver("zip", { zlib: { level: 6 } });
      archive.pipe(res);
      for (const item of [exp.mp4Path, exp.srtPath, exp.vttPath, exp.thumbnailPath]) {
        if (item && fs.existsSync(item)) {
          archive.file(item, { name: path.basename(item) });
        }
      }
      await archive.finalize();
      return;
    }
    res.status(400).json({ error: "Unsupported download type." });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/re-export", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const exp = await Export.findOne({ _id: req.params.id, ownerId: req.userId }).lean();
    if (!exp) {
      res.status(404).json({ error: "Export not found." });
      return;
    }
    const job = await RenderJob.create({
      ownerId: req.userId,
      projectId: exp.projectId,
      status: "queued",
      progress: 0,
      stageMessage: "Re-export queued...",
      resolution: exp.resolution,
      aspectRatio: exp.aspectRatio,
      fps: exp.fps,
      quality: "standard",
      burnSubtitles: true,
      includeMusic: true,
    });
    setImmediate(() => {
      executeRenderJob(job._id.toString()).catch((err) => console.error("[ReExport]", err));
    });
    res.status(202).json({ job });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const exp = await Export.findOneAndDelete({ _id: req.params.id, ownerId: req.userId });
    if (!exp) {
      res.status(404).json({ error: "Export not found." });
      return;
    }
    for (const f of [exp.mp4Path, exp.srtPath, exp.vttPath, exp.thumbnailPath]) {
      if (f && fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {
          // ignore
        }
      }
    }
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
