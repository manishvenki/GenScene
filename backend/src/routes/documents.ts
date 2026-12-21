import fs from "fs";
import path from "path";
import { Router } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { documentUpload } from "../middleware/upload";
import { ExtractedContent } from "../models/ExtractedContent";
import { Project } from "../models/Project";
import { SourceDocument } from "../models/SourceDocument";
import { aiService } from "../services/aiServiceClient";
import { env } from "../config/env";
import { storageDir } from "../config/storage";

const router = Router();

router.get("/", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const filter: Record<string, unknown> = { ownerId: req.userId };
    if (typeof req.query.projectId === "string") filter.projectId = req.query.projectId;
    const docs = await SourceDocument.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ documents: docs });
  } catch (err) {
    next(err);
  }
});

router.post("/upload", requireAuth, documentUpload.array("files", 10), async (req: AuthRequest, res, next) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    if (!files.length) {
      res.status(400).json({ error: "No files uploaded." });
      return;
    }
    const projectId = typeof req.body.projectId === "string" && req.body.projectId ? req.body.projectId : undefined;
    const extractionMode = typeof req.body.extractionMode === "string" ? req.body.extractionMode : "complete_overview";

    const results = [];
    for (const f of files) {
      const ext = path.extname(f.originalname).toLowerCase();
      const doc = await SourceDocument.create({
        ownerId: req.userId,
        projectId,
        originalName: f.originalname,
        storedFilename: f.filename,
        storagePath: f.path,
        mimeType: f.mimetype,
        fileExt: ext,
        sizeBytes: f.size,
        status: "extracting",
        extractionMode,
      });

      let extracted = null;
      if ([".pdf", ".docx", ".xlsx", ".xls", ".csv", ".pptx", ".txt", ".md"].includes(ext)) {
        try {
          const data = await aiService.extractDocument(f.path);
          extracted = await ExtractedContent.create({
            ownerId: req.userId,
            projectId,
            sourceDocumentId: doc._id,
            sourceType: "document",
            fileType: String(data.fileType || ext.replace(".", "")),
            title: String((data.metadata as Record<string, unknown>)?.title || f.originalname),
            metadata: (data.metadata as Record<string, unknown>) || {},
            sections: (data.sections as unknown[]) || [],
            worksheets: (data.worksheets as unknown[]) || [],
            headings: (data.headings as unknown[]) || [],
            tables: (data.tables as unknown[]) || [],
            chartRecommendations: (data.chartRecommendations as unknown[]) || [],
            recommendations: (data.recommendations as string[]) || [],
            summaryStats: (data.summaryStats as Record<string, unknown>) || {},
            fullText: String(data.fullText || ""),
          });
          doc.status = "extracted";
          doc.summaryStats = (data.summaryStats as Record<string, unknown>) || {};
          await doc.save();
        } catch (err) {
          doc.status = "failed";
          doc.errorMessage = err instanceof Error ? err.message : "Extraction failed";
          await doc.save();
        }
      } else {
        doc.status = "extracted";
        await doc.save();
      }

      if (projectId) {
        await Project.findOneAndUpdate(
          { _id: projectId, ownerId: req.userId },
          { $addToSet: { sourceIds: doc._id } }
        );
      }

      results.push({ document: doc, extracted });
    }

    res.status(201).json({ results });
  } catch (err) {
    next(err);
  }
});

// Load built-in sample dataset (Project63 Excel, Sample SOP DOCX, Sample PDF) cleanly into storage & extract
router.post("/load-sample", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const sampleName = String(req.body.sample || "project63");
    const map: Record<string, { file: string; mime: string }> = {
      project63: {
        file: "project63_company_dataset.xlsx",
        mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      sop: {
        file: "sample_sop.docx",
        mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
      pdf: {
        file: "sample_overview.pdf",
        mime: "application/pdf",
      },
    };
    const spec = map[sampleName];
    if (!spec) {
      res.status(400).json({ error: "Unknown sample identifier." });
      return;
    }
    const srcPath = path.join(env.ROOT_DIR, "samples", spec.file);
    if (!fs.existsSync(srcPath)) {
      res.status(404).json({ error: `Sample file not found: ${spec.file}. Run samples:generate first.` });
      return;
    }
    const storedName = `${Date.now()}-sample-${spec.file}`;
    const destPath = path.join(storageDir("uploads"), storedName);
    fs.copyFileSync(srcPath, destPath);
    const stat = fs.statSync(destPath);
    const ext = path.extname(spec.file).toLowerCase();

    const doc = await SourceDocument.create({
      ownerId: req.userId,
      projectId: req.body.projectId || undefined,
      originalName: spec.file,
      storedFilename: storedName,
      storagePath: destPath,
      mimeType: spec.mime,
      fileExt: ext,
      sizeBytes: stat.size,
      status: "extracting",
    });

    const data = await aiService.extractDocument(destPath);
    const extracted = await ExtractedContent.create({
      ownerId: req.userId,
      projectId: req.body.projectId || undefined,
      sourceDocumentId: doc._id,
      sourceType: "document",
      fileType: String(data.fileType || ext.replace(".", "")),
      title: String((data.metadata as Record<string, unknown>)?.title || spec.file),
      metadata: (data.metadata as Record<string, unknown>) || {},
      sections: (data.sections as unknown[]) || [],
      worksheets: (data.worksheets as unknown[]) || [],
      headings: (data.headings as unknown[]) || [],
      tables: (data.tables as unknown[]) || [],
      chartRecommendations: (data.chartRecommendations as unknown[]) || [],
      recommendations: (data.recommendations as string[]) || [],
      summaryStats: (data.summaryStats as Record<string, unknown>) || {},
      fullText: String(data.fullText || ""),
    });
    doc.status = "extracted";
    doc.summaryStats = (data.summaryStats as Record<string, unknown>) || {};
    await doc.save();

    res.status(201).json({ document: doc, extracted });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/extracted", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const extracted = await ExtractedContent.findOne({
      sourceDocumentId: req.params.id,
      ownerId: req.userId,
    }).lean();
    if (!extracted) {
      res.status(404).json({ error: "Extracted content not found." });
      return;
    }
    res.json({ extracted });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const doc = await SourceDocument.findOneAndDelete({ _id: req.params.id, ownerId: req.userId });
    if (!doc) {
      res.status(404).json({ error: "Document not found." });
      return;
    }
    if (doc.storagePath && fs.existsSync(doc.storagePath)) {
      fs.unlinkSync(doc.storagePath);
    }
    await ExtractedContent.deleteMany({ sourceDocumentId: doc._id });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
