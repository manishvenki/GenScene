import mongoose, { Document, Schema, Types } from "mongoose";

export interface IRenderStageTimings {
  preparingMs?: number;
  narratingMs?: number;
  subtitlesMs?: number;
  audioMixMs?: number;
  renderingMs?: number;
  encodingMs?: number;
  verifyingMs?: number;
  totalMs?: number;
}

export interface IRenderJob extends Document {
  ownerId: Types.ObjectId;
  projectId: Types.ObjectId;
  status: "queued" | "preparing" | "narrating" | "composing" | "encoding" | "verifying" | "completed" | "failed" | "cancelled";
  progress: number;
  stageMessage: string;
  resolution: string;
  aspectRatio: string;
  fps: number;
  quality: "fast" | "balanced" | "high" | "draft" | "standard";
  burnSubtitles: boolean;
  includeMusic: boolean;
  incrementalEnabled: boolean;
  encoderUsed?: string;
  concurrencyUsed?: number;
  stageTimings?: IRenderStageTimings;
  cacheStats?: {
    sceneHits: number;
    sceneMisses: number;
    audioHits: number;
    audioMisses: number;
  };
  outputPath?: string;
  srtPath?: string;
  vttPath?: string;
  thumbnailPath?: string;
  durationSec?: number;
  fileSizeBytes?: number;
  renderTimeSec?: number;
  ffprobeSummary?: Record<string, unknown>;
  errorMessage?: string;
  cancelled: boolean;
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RenderJobSchema = new Schema<IRenderJob>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    status: {
      type: String,
      enum: ["queued", "preparing", "narrating", "composing", "encoding", "verifying", "completed", "failed", "cancelled"],
      default: "queued",
      index: true,
    },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    stageMessage: { type: String, default: "Queued for rendering" },
    resolution: { type: String, default: "1920x1080" },
    aspectRatio: { type: String, default: "16:9" },
    fps: { type: Number, default: 24 },
    quality: { type: String, enum: ["fast", "balanced", "high", "draft", "standard"], default: "balanced" },
    burnSubtitles: { type: Boolean, default: true },
    includeMusic: { type: Boolean, default: true },
    incrementalEnabled: { type: Boolean, default: true },
    encoderUsed: { type: String, default: "" },
    concurrencyUsed: { type: Number, default: 1 },
    stageTimings: { type: Schema.Types.Mixed, default: {} },
    cacheStats: { type: Schema.Types.Mixed, default: { sceneHits: 0, sceneMisses: 0, audioHits: 0, audioMisses: 0 } },
    outputPath: { type: String, default: "" },
    srtPath: { type: String, default: "" },
    vttPath: { type: String, default: "" },
    thumbnailPath: { type: String, default: "" },
    durationSec: { type: Number, default: 0 },
    fileSizeBytes: { type: Number, default: 0 },
    renderTimeSec: { type: Number, default: 0 },
    ffprobeSummary: { type: Schema.Types.Mixed, default: null },
    errorMessage: { type: String, default: "" },
    cancelled: { type: Boolean, default: false },
    startedAt: { type: Date },
    completedAt: { type: Date },
  },
  { collection: "genscene_render_jobs", timestamps: true }
);

export const RenderJob = mongoose.model<IRenderJob>("RenderJob", RenderJobSchema);
