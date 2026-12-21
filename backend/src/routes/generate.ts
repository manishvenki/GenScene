import { Router } from "express";
import { z } from "zod";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { ExtractedContent } from "../models/ExtractedContent";
import { Project } from "../models/Project";
import { Scene } from "../models/Scene";
import { Storyboard } from "../models/Storyboard";
import { VideoScript } from "../models/VideoScript";
import { WebsiteScan } from "../models/WebsiteScan";
import { aiService, AiServiceHttpError } from "../services/aiServiceClient";

const router = Router();

const GenerateStoryboardSchema = z.object({
  projectId: z.string(),
  topic: z.string().optional(),
  purpose: z.string().optional(),
  mode: z.enum(["ai_generator", "corporate", "document", "website", "presentation", "sop"]).default("ai_generator"),
  sceneCount: z.number().int().min(3).max(16).default(10),
  durationTargetSec: z.number().min(20).max(600).default(120),
  tone: z.string().optional(),
  audience: z.string().optional(),
  language: z.string().default("English"),
  additionalContext: z.string().max(40000).optional(),
  sourceDocumentIds: z.array(z.string()).optional(),
  websiteScanId: z.string().optional(),
  provider: z.enum(["gemini", "groq"]).default("gemini"),
  extractionFocus: z.string().optional(),
});

router.post("/storyboard", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = GenerateStoryboardSchema.parse(req.body);
    const project = await Project.findOne({ _id: data.projectId, ownerId: req.userId });
    if (!project) {
      res.status(404).json({ error: "Project not found." });
      return;
    }

    project.status = "Analysing";
    await project.save();

    // Gather all grounded source material
    const contextBlocks: string[] = [];
    if (data.additionalContext?.trim()) {
      contextBlocks.push(`USER BRIEF & CONTEXT:\n${data.additionalContext.trim()}`);
    }
    const docIds = data.sourceDocumentIds?.length
      ? data.sourceDocumentIds
      : project.sourceIds.map((id) => id.toString());

    if (docIds.length) {
      const extractedDocs = await ExtractedContent.find({
        sourceDocumentId: { $in: docIds },
        ownerId: req.userId,
      }).lean();
      for (const ed of extractedDocs) {
        contextBlocks.push(`SOURCE DOCUMENT (${ed.title} - ${ed.fileType}):\n${ed.fullText.slice(0, 18000)}`);
      }
    }

    const scanId = data.websiteScanId || project.websiteScanId?.toString();
    if (scanId) {
      const scan = await WebsiteScan.findOne({ _id: scanId, ownerId: req.userId }).lean();
      if (scan) {
        contextBlocks.push(
          `WEBSITE SCAN (${scan.url}):\nCompany: ${scan.companyName}\nSummary: ${scan.companySummary}\nServices: ${scan.services.join(", ")}\nKey Findings: ${scan.keyFindings.join("; ")}`
        );
      }
    }

    const groundedText = contextBlocks.join("\n\n---\n\n").slice(0, 32000);
    const avgSceneDur = Math.max(6, Math.round(data.durationTargetSec / data.sceneCount));

    const sopInstruction =
      data.mode === "sop"
        ? `This is a formal Standard Operating Procedure (SOP) training video. Preserve exact step numbers, prerequisites, required tools, warnings, responsibilities, and checklist items from the source. Include "sopData" object with keys: title, objective, scope, prerequisites[], requiredTools[], steps[], responsibilities[], warnings[], bestPractices[], finalChecklist[]. Use layouts like "sop-step", "process-flow", "warning", "checklist".`
        : "";

    const prompt = `Create a complete, polished, fact-grounded corporate video script and storyboard in JSON.

PROJECT TITLE: ${data.topic || project.title}
MODE: ${data.mode}
CATEGORY: ${project.category}
PURPOSE: ${data.purpose || project.description || "Inform and engage the target audience"}
EXTRACTION FOCUS: ${data.extractionFocus || "Complete overview"}
TARGET AUDIENCE: ${data.audience || project.audience}
TONE: ${data.tone || project.tone}
LANGUAGE: ${data.language}
TARGET DURATION: ~${data.durationTargetSec} seconds (${data.sceneCount} scenes, ~${avgSceneDur}s narration each)
${sopInstruction}

STRICT GROUNDING RULES:
- Never invent statistics, client names, certifications, or unverified claims.
- If the source describes illustrative content, keep statements measured and accurate to the source.
- Make narration sound natural, crisp, executive-ready, and suitable for spoken voice-over.

SOURCE MATERIAL:
${groundedText || "(No external file uploaded — base strictly on the provided topic, purpose, and audience.)"}

RETURN ONLY VALID JSON WITH THIS EXACT SCHEMA:
{
  "concept": "1-2 sentence creative concept",
  "companyOverview": "2-4 sentence summary if applicable",
  "openingHook": "Strong 1-2 sentence opening hook",
  "closingCta": "Clear closing statement & CTA",
  "sopData": null,
  "scenes": [
    {
      "order": 1,
      "title": "Concise slide title (max 8 words)",
      "subtitle": "Short supporting subtitle",
      "layout": "cover | agenda | title-bullets | split | cards | process-flow | chart | sop-step | warning | checklist | closing",
      "badge": "Short uppercase label e.g. OVERVIEW",
      "bullets": ["Concise point 1", "Concise point 2", "Concise point 3"],
      "narration": "Natural spoken voice-over text (~18-32 words for 10-14 seconds).",
      "visualDescription": "Description of imagery/visual composition",
      "lowerThird": "Optional subtle lower third caption",
      "logoText": "Brand or company short name",
      "transition": "fade | slide | zoom",
      "animation": "fade-up | slide-in | scale",
      "durationSec": ${avgSceneDur},
      "processSteps": [{"step": 1, "title": "Step Name", "detail": "Short detail"}],
      "checklistItems": ["Optional checklist item"],
      "warningText": "Optional warning text for warning layout",
      "chartData": [{"label": "Item", "value": 40}]
    }
  ]
}
Produce exactly ${data.sceneCount} scenes, starting with a "cover" scene and ending with a "closing" scene.`;

    const systemInstruction =
      "You are GenScene's senior video scriptwriter and storyboard architect. Output strictly valid JSON matching the requested schema. Zero markdown fences, zero invented facts.";

    let aiRes;
    try {
      aiRes =
        data.provider === "groq"
          ? await aiService.generateGroq({ prompt, systemInstruction, expectJson: true, maxTokens: 4096 })
          : await aiService.generateGemini({ prompt, systemInstruction, expectJson: true, maxTokens: 8192 });
    } catch (primaryErr) {
      // If Gemini is temporarily overloaded (503/429/502/504), gracefully try real Groq AI provider if configured.
      const status = primaryErr instanceof AiServiceHttpError ? primaryErr.statusCode : 500;
      const isTransient =
        status === 503 ||
        status === 429 ||
        status === 502 ||
        status === 504 ||
        /503|UNAVAILABLE|high demand|overloaded|timeout|abort/i.test(
          primaryErr instanceof Error ? primaryErr.message : ""
        );
      if (data.provider === "gemini" && isTransient) {
        try {
          console.warn("[Generate] Gemini temporarily unavailable, falling back to configured Groq provider...");
          aiRes = await aiService.generateGroq({
            prompt: prompt.slice(0, 14000),
            systemInstruction,
            expectJson: true,
            maxTokens: 4096,
          });
        } catch {
          project.status = "Failed";
          project.lastError = primaryErr instanceof Error ? primaryErr.message : "AI providers temporarily unavailable.";
          await project.save();
          throw primaryErr;
        }
      } else {
        project.status = "Failed";
        project.lastError = primaryErr instanceof Error ? primaryErr.message : "AI generation failed.";
        await project.save();
        throw primaryErr;
      }
    }

    const payload = (aiRes.json || {}) as Record<string, unknown>;
    const rawScenes = Array.isArray(payload.scenes) ? (payload.scenes as Array<Record<string, unknown>>) : [];
    if (!rawScenes.length) {
      project.status = "Failed";
      project.lastError = "AI provider did not return valid scenes JSON.";
      await project.save();
      res.status(502).json({ error: project.lastError });
      return;
    }

    const fullNarration = rawScenes.map((s) => String(s.narration || "")).filter(Boolean).join("\n\n");

    const scriptDoc = await VideoScript.create({
      ownerId: req.userId,
      projectId: project._id,
      concept: String(payload.concept || ""),
      openingHook: String(payload.openingHook || ""),
      fullNarration,
      closingCta: String(payload.closingCta || ""),
      companyOverview: String(payload.companyOverview || ""),
      sopData: (payload.sopData as Record<string, unknown>) || null,
      provider: aiRes.provider,
      modelName: aiRes.model,
      version: 1,
    });

    const totalEstimatedSec = rawScenes.reduce((acc, s) => acc + (Number(s.durationSec) || avgSceneDur), 0);
    const storyboardDoc = await Storyboard.create({
      ownerId: req.userId,
      projectId: project._id,
      scriptId: scriptDoc._id,
      title: project.title,
      totalEstimatedSec,
      sceneCount: rawScenes.length,
      theme: project.theme,
      version: 1,
    });

    // Replace existing scenes cleanly
    await Scene.deleteMany({ projectId: project._id });
    const validLayouts = new Set([
      "cover", "agenda", "title-bullets", "split", "cards", "process-flow", "chart", "sop-step", "warning", "checklist", "quote", "closing",
    ]);
    const validTransitions = new Set(["fade", "slide", "zoom", "wipe", "none"]);
    const validAnims = new Set(["fade-up", "slide-in", "scale", "typewriter", "none"]);

    const scenesToInsert = rawScenes.map((s, idx) => {
      const layout = String(s.layout || "title-bullets");
      const transition = String(s.transition || "fade");
      const animation = String(s.animation || "fade-up");
      return {
        ownerId: req.userId,
        projectId: project._id,
        storyboardId: storyboardDoc._id,
        order: idx + 1,
        title: String(s.title || `Scene ${idx + 1}`).slice(0, 120),
        subtitle: String(s.subtitle || "").slice(0, 240),
        layout: validLayouts.has(layout) ? layout : "title-bullets",
        bullets: Array.isArray(s.bullets) ? s.bullets.map(String).slice(0, 8) : [],
        narration: String(s.narration || s.title || " "),
        visualDescription: String(s.visualDescription || ""),
        badge: String(s.badge || ""),
        lowerThird: String(s.lowerThird || ""),
        logoText: String(s.logoText || "GenScene"),
        transition: validTransitions.has(transition) ? transition : "fade",
        animation: validAnims.has(animation) ? animation : "fade-up",
        durationSec: Math.max(4, Math.min(90, Number(s.durationSec) || avgSceneDur)),
        processSteps: Array.isArray(s.processSteps) ? s.processSteps : [],
        checklistItems: Array.isArray(s.checklistItems) ? s.checklistItems.map(String) : [],
        warningText: String(s.warningText || ""),
        chartData: Array.isArray(s.chartData) ? s.chartData : [],
      };
    });

    const createdScenes = await Scene.insertMany(scenesToInsert);

    project.status = "Script Ready";
    project.lastError = "";
    if (aiRes.provider === "groq") {
      project.aiUsage.groqCalls = (project.aiUsage.groqCalls || 0) + 1;
    } else {
      project.aiUsage.geminiCalls = (project.aiUsage.geminiCalls || 0) + 1;
    }
    project.aiUsage.tokensUsed = (project.aiUsage.tokensUsed || 0) + (aiRes.usage?.totalTokens || 0);
    await project.save();

    res.status(201).json({
      project,
      script: scriptDoc,
      storyboard: storyboardDoc,
      scenes: createdScenes,
      usage: aiRes.usage,
    });
  } catch (err) {
    next(err);
  }
});

// Fast text transformation via Groq
router.post("/rewrite", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      text: z.string().min(1).max(6000),
      instruction: z.string().min(1).max(500),
      provider: z.enum(["groq", "gemini"]).default("groq"),
    });
    const data = schema.parse(req.body);
    const prompt = `Instruction: ${data.instruction}\n\nText:\n${data.text}\n\nReturn ONLY the rewritten text.`;
    const aiRes =
      data.provider === "groq"
        ? await aiService.generateGroq({ prompt, maxTokens: 1024, temperature: 0.4 })
        : await aiService.generateGemini({ prompt, maxTokens: 2048, temperature: 0.4 });
    res.json({ text: aiRes.text.trim(), provider: aiRes.provider, model: aiRes.model, usage: aiRes.usage });
  } catch (err) {
    next(err);
  }
});

export default router;
