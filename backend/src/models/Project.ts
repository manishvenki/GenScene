import mongoose, { Document, Schema, Types } from "mongoose";

export type ProjectStatus =
  | "Draft"
  | "Analysing"
  | "Script Ready"
  | "Generating"
  | "Rendering"
  | "Completed"
  | "Failed";

export type ProjectType =
  | "corporate"
  | "website"
  | "document"
  | "ai_generator"
  | "presentation"
  | "sop"
  | "editor";

export interface IProject extends Document {
  ownerId: Types.ObjectId;
  title: string;
  description: string;
  projectType: ProjectType;
  category: string;
  status: ProjectStatus;
  aspectRatio: "16:9" | "9:16" | "1:1";
  resolution: "1920x1080" | "1080x1920" | "1080x1080";
  fps: 24 | 25 | 30;
  durationTargetSec: number;
  actualDurationSec: number;
  language: string;
  tone: string;
  audience: string;
  theme: string;
  musicEnabled: boolean;
  musicVolume: number;
  voiceProvider: string;
  voiceId: string;
  voiceRate: number;
  voicePitch: number;
  subtitleEnabled: boolean;
  subtitleStyle: {
    fontFamily: string;
    fontSize: number;
    position: "bottom" | "top" | "center";
    textColor: string;
    highlightColor: string;
    backgroundColor: string;
    outlineColor: string;
    animation: "none" | "fade" | "word-highlight";
    safeMarginPx: number;
  };
  sourceIds: Types.ObjectId[];
  websiteScanId?: Types.ObjectId;
  thumbnailPath?: string;
  tags: string[];
  disclaimer?: string;
  aiUsage: {
    geminiCalls: number;
    groqCalls: number;
    tokensUsed: number;
    ttsCalls: number;
  };
  renderTimeSec: number;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ProjectSchema = new Schema<IProject>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 4000 },
    projectType: {
      type: String,
      enum: ["corporate", "website", "document", "ai_generator", "presentation", "sop", "editor"],
      default: "ai_generator",
    },
    category: { type: String, default: "Corporate overview" },
    status: {
      type: String,
      enum: ["Draft", "Analysing", "Script Ready", "Generating", "Rendering", "Completed", "Failed"],
      default: "Draft",
      index: true,
    },
    aspectRatio: { type: String, enum: ["16:9", "9:16", "1:1"], default: "16:9" },
    resolution: { type: String, enum: ["1920x1080", "1080x1920", "1080x1080"], default: "1920x1080" },
    fps: { type: Number, enum: [24, 25, 30], default: 30 },
    durationTargetSec: { type: Number, default: 120, min: 10, max: 1800 },
    actualDurationSec: { type: Number, default: 0 },
    language: { type: String, default: "en-IN" },
    tone: { type: String, default: "Formal, professional, confident and informative" },
    audience: { type: String, default: "Business owners, enterprises and professionals" },
    theme: { type: String, default: "midnight-purple" },
    musicEnabled: { type: Boolean, default: true },
    musicVolume: { type: Number, default: 0.14, min: 0, max: 1 },
    voiceProvider: { type: String, default: "edge" },
    voiceId: { type: String, default: "en-IN-PrabhatNeural" },
    voiceRate: { type: Number, default: 1.0, min: 0.5, max: 2.0 },
    voicePitch: { type: Number, default: 0, min: -20, max: 20 },
    subtitleEnabled: { type: Boolean, default: true },
    subtitleStyle: {
      fontFamily: { type: String, default: "Inter" },
      fontSize: { type: Number, default: 34 },
      position: { type: String, enum: ["bottom", "top", "center"], default: "bottom" },
      textColor: { type: String, default: "#F7F7FC" },
      highlightColor: { type: String, default: "#C56AFF" },
      backgroundColor: { type: String, default: "rgba(9,11,22,0.78)" },
      outlineColor: { type: String, default: "#000000" },
      animation: { type: String, enum: ["none", "fade", "word-highlight"], default: "word-highlight" },
      safeMarginPx: { type: Number, default: 60 },
    },
    sourceIds: [{ type: Schema.Types.ObjectId, ref: "SourceDocument" }],
    websiteScanId: { type: Schema.Types.ObjectId, ref: "WebsiteScan" },
    thumbnailPath: { type: String, default: "" },
    tags: [{ type: String }],
    disclaimer: { type: String, default: "" },
    aiUsage: {
      geminiCalls: { type: Number, default: 0 },
      groqCalls: { type: Number, default: 0 },
      tokensUsed: { type: Number, default: 0 },
      ttsCalls: { type: Number, default: 0 },
    },
    renderTimeSec: { type: Number, default: 0 },
    lastError: { type: String, default: "" },
  },
  { collection: "genscene_projects", timestamps: true }
);

ProjectSchema.index({ ownerId: 1, updatedAt: -1 });

export const Project = mongoose.model<IProject>("Project", ProjectSchema);
