export type ProjectStatus =
  | "Draft"
  | "Analysing"
  | "Script Ready"
  | "Generating"
  | "Rendering"
  | "Completed"
  | "Failed";

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt?: string;
}

export interface SubtitleStyle {
  fontFamily: string;
  fontSize: number;
  position: "bottom" | "top" | "center";
  textColor: string;
  highlightColor: string;
  backgroundColor: string;
  outlineColor?: string;
  animation?: "none" | "fade" | "word-highlight";
  safeMarginPx?: number;
}

export interface Project {
  _id: string;
  title: string;
  description: string;
  projectType: string;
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
  subtitleStyle: SubtitleStyle;
  disclaimer?: string;
  renderTimeSec: number;
  lastError?: string;
  aiUsage?: {
    geminiCalls: number;
    groqCalls: number;
    tokensUsed: number;
    ttsCalls: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface Scene {
  _id: string;
  projectId: string;
  order: number;
  title: string;
  subtitle: string;
  layout: string;
  bullets: string[];
  narration: string;
  visualDescription: string;
  badge?: string;
  lowerThird?: string;
  logoText?: string;
  transition: string;
  animation: string;
  durationSec: number;
  audioPath?: string;
  audioDurationSec?: number;
  accentColor?: string;
  backgroundColor?: string;
  textColor?: string;
  processSteps?: Array<{ step: number; title: string; detail: string }>;
  checklistItems?: string[];
  warningText?: string;
  chartData?: Array<{ label: string; value: number }>;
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
  volume?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
}

export interface SubtitleCue {
  id: number;
  start: number;
  end: number;
  text: string;
  words?: Array<{ word: string; start: number; end: number }>;
}

export interface SubtitleRecord {
  _id: string;
  projectId: string;
  language: string;
  source: string;
  cues: SubtitleCue[];
  srtPath?: string;
  vttPath?: string;
}

export interface RenderJob {
  _id: string;
  projectId: string;
  status: string;
  progress: number;
  stageMessage: string;
  resolution: string;
  fps: number;
  quality?: "fast" | "balanced" | "high" | "draft" | "standard";
  incrementalEnabled?: boolean;
  encoderUsed?: string;
  concurrencyUsed?: number;
  renderTimeSec?: number;
  stageTimings?: {
    preparingMs?: number;
    narratingMs?: number;
    subtitlesMs?: number;
    audioMixMs?: number;
    renderingMs?: number;
    encodingMs?: number;
    verifyingMs?: number;
    totalMs?: number;
  };
  cacheStats?: {
    sceneHits: number;
    sceneMisses: number;
    audioHits: number;
    audioMisses: number;
  };
  durationSec?: number;
  fileSizeBytes?: number;
  errorMessage?: string;
  createdAt: string;
}

export interface ExportRecord {
  _id: string;
  projectId: string;
  projectTitle: string;
  resolution: string;
  aspectRatio: string;
  fps: number;
  durationSec: number;
  fileSizeBytes: number;
  videoCodec: string;
  audioCodec?: string;
  verified: boolean;
  status: string;
  createdAt: string;
  ffprobeSummary?: Record<string, unknown>;
}

export interface MediaAsset {
  _id: string;
  name: string;
  folder: string;
  assetType: "image" | "video" | "audio" | "logo" | "document";
  mimeType: string;
  sizeBytes: number;
  usageRights: string;
  createdAt: string;
}

export interface VoiceProviderInfo {
  id: string;
  name: string;
  available: boolean;
  reason: string;
}

export interface VoiceItem {
  id: string;
  provider: string;
  name: string;
  gender: string;
  accent: string;
  language: string;
  style: string;
}
