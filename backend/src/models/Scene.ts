import mongoose, { Document, Schema, Types } from "mongoose";

export type SceneLayout =
  | "cover"
  | "agenda"
  | "title-bullets"
  | "split"
  | "cards"
  | "process-flow"
  | "chart"
  | "sop-step"
  | "warning"
  | "checklist"
  | "quote"
  | "product-showcase"
  | "closing";

export interface IScene extends Document {
  ownerId: Types.ObjectId;
  projectId: Types.ObjectId;
  storyboardId?: Types.ObjectId;
  order: number;
  title: string;
  subtitle: string;
  layout: SceneLayout;
  bullets: string[];
  narration: string;
  visualDescription: string;
  badge?: string;
  lowerThird?: string;
  logoText?: string;
  transition: "fade" | "slide" | "zoom" | "wipe" | "none";
  animation: "fade-up" | "slide-in" | "scale" | "typewriter" | "none";
  durationSec: number;
  audioPath?: string;
  audioDurationSec?: number;
  backgroundImagePath?: string;
  imageUrl?: string;
  productMeta?: {
    name?: string;
    brand?: string;
    currentPrice?: number | null;
    originalPrice?: number | null;
    currency?: string;
    discountText?: string;
    availability?: string;
    sku?: string;
    productUrl?: string;
  };
  accentColor?: string;
  backgroundColor?: string;
  textColor?: string;
  chartData?: Array<{ label: string; value: number }>;
  processSteps?: Array<{ step: number; title: string; detail: string }>;
  checklistItems?: string[];
  warningText?: string;
  wordTimestamps: Array<{ word: string; start: number; end: number }>;
  volume: number;
  fadeInSec: number;
  fadeOutSec: number;
  trimStartSec: number;
  trimEndSec: number;
  createdAt: Date;
  updatedAt: Date;
}

const SceneSchema = new Schema<IScene>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    storyboardId: { type: Schema.Types.ObjectId, ref: "Storyboard" },
    order: { type: Number, required: true, index: true },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: "" },
    layout: {
      type: String,
      enum: ["cover", "agenda", "title-bullets", "split", "cards", "process-flow", "chart", "sop-step", "warning", "checklist", "quote", "product-showcase", "closing"],
      default: "title-bullets",
    },
    bullets: { type: [String], default: [] },
    narration: { type: String, required: true },
    visualDescription: { type: String, default: "" },
    badge: { type: String, default: "" },
    lowerThird: { type: String, default: "" },
    logoText: { type: String, default: "" },
    transition: { type: String, enum: ["fade", "slide", "zoom", "wipe", "none"], default: "fade" },
    animation: { type: String, enum: ["fade-up", "slide-in", "scale", "typewriter", "none"], default: "fade-up" },
    durationSec: { type: Number, default: 10, min: 2, max: 180 },
    audioPath: { type: String, default: "" },
    audioDurationSec: { type: Number, default: 0 },
    backgroundImagePath: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    productMeta: { type: Schema.Types.Mixed, default: null },
    accentColor: { type: String, default: "" },
    backgroundColor: { type: String, default: "" },
    textColor: { type: String, default: "" },
    chartData: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    processSteps: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    checklistItems: { type: [String], default: [] },
    warningText: { type: String, default: "" },
    wordTimestamps: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    volume: { type: Number, default: 1, min: 0, max: 2 },
    fadeInSec: { type: Number, default: 0.4, min: 0, max: 5 },
    fadeOutSec: { type: Number, default: 0.4, min: 0, max: 5 },
    trimStartSec: { type: Number, default: 0, min: 0 },
    trimEndSec: { type: Number, default: 0, min: 0 },
  },
  { collection: "genscene_scenes", timestamps: true }
);

SceneSchema.index({ projectId: 1, order: 1 });

export const Scene = mongoose.model<IScene>("Scene", SceneSchema);
