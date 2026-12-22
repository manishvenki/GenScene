import mongoose, { Document, Schema, Types } from "mongoose";

export interface IWebsiteStructuredProfile {
  companyName: string;
  tagline: string;
  industry: string;
  about: string;
  background: string;
  mission: string;
  vision: string;
  locations: string[];
  products: string[];
  services: string[];
  features: string[];
  targetAudience: string[];
  differentiators: string[];
  businessModel: string;
  customerSegments: string[];
  operationalApproach: string;
  valueProposition: string;
  publicContact: string[];
  technologies: string[];
  platforms: string[];
  integrations: string[];
  capabilities: string[];
  conflictingInfo: string[];
  duplicateContentNotes: string[];
  outdatedIndicators: string[];
}

export interface IWebsiteCompanyOverview {
  introduction: string;
  background: string;
  industryOverview: string;
  missionVision: string;
  productsAndServices: string;
  targetCustomers: string;
  businessOperations: string;
  technologyCapabilities: string;
  valuePropositions: string;
  summary: string;
}

export interface IWebsiteProductItem {
  id: string;
  name: string;
  description?: string;
  brand?: string;
  sku?: string;
  category?: string;
  currentPrice?: number | null;
  originalPrice?: number | null;
  currency?: string;
  discountText?: string;
  availability?: string;
  imageUrl?: string;
  localImageUrl?: string;
  productUrl?: string;
  sourceUrl?: string;
  extractionSource?: string;
  selected?: boolean;
}

export interface IWebsiteVisualAsset {
  url: string;
  localUrl?: string;
  alt?: string;
  width?: number;
  height?: number;
  kind?: string;
  pageUrl?: string;
  contentType?: string;
  status: "cached" | "remote" | "failed";
}

export interface IWebsiteScan extends Document {
  ownerId: Types.ObjectId;
  projectId?: Types.ObjectId;
  renderJobId?: Types.ObjectId;
  url: string;
  normalizedUrl: string;
  domain: string;
  maxPages: number;
  maxDepth: number;
  autoCreateVideo: boolean;
  autoRender: boolean;
  videoObjective?: string;
  targetDurationSec: number;
  voiceProvider: string;
  voiceId: string;
  theme: string;
  aspectRatio: "16:9" | "9:16" | "1:1";
  websiteType?: string;
  extractionMethodsUsed?: string[];
  extractionConfidence?: "high" | "medium" | "low";
  totalItemsReported?: number | null;
  totalItemsReportedText?: string;
  breadcrumbs?: string[];
  promotionalBanners?: string[];
  productsCatalogue?: IWebsiteProductItem[];
  visualAssets?: IWebsiteVisualAsset[];
  screenshotFilename?: string;
  factVsInference?: {
    extractedFacts: string[];
    aiInterpretations: string[];
  };
  stageTimings?: Record<string, number>;
  robotsAllowed: boolean;
  robotsNote: string;
  crawlDelayMs: number;
  jsRenderedHint: boolean;
  pagesScanned: number;
  pagesExtracted: number;
  pagesFailed: number;
  duplicateBlocksRemoved: number;
  tablesExtracted: number;
  images: Array<{ url: string; alt: string; pageUrl: string }>;
  canonicalUrls: string[];
  contactInfo: { emails: string[]; phones: string[] };
  pages: Array<{
    url: string;
    canonicalUrl?: string;
    title: string;
    headings: string[];
    description: string;
    textExcerpt: string;
    wordCount: number;
    tablesCount?: number;
    imagesCount?: number;
    status: "ok" | "blocked" | "error";
    error?: string;
  }>;
  companyName?: string;
  industry?: string;
  tagline?: string;
  companySummary?: string;
  services: string[];
  products: string[];
  audience: string[];
  processes: string[];
  keyFindings: string[];
  missingInfoWarnings: string[];
  conflictingInfo: string[];
  structuredProfile?: IWebsiteStructuredProfile;
  overview?: IWebsiteCompanyOverview;
  sourceReferences: Array<{ field: string; sourceUrl: string; title: string }>;
  providerUsed: string;
  stage: string;
  stageIndex: number;
  stageMessage: string;
  progress: number;
  cancelled: boolean;
  status: "queued" | "scanning" | "completed" | "failed" | "cancelled";
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WebsiteScanSchema = new Schema<IWebsiteScan>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", index: true },
    renderJobId: { type: Schema.Types.ObjectId, ref: "RenderJob" },
    url: { type: String, required: true },
    normalizedUrl: { type: String, default: "", index: true },
    domain: { type: String, required: true },
    maxPages: { type: Number, default: 6 },
    maxDepth: { type: Number, default: 2 },
    autoCreateVideo: { type: Boolean, default: false },
    autoRender: { type: Boolean, default: false },
    videoObjective: { type: String, default: "auto" },
    targetDurationSec: { type: Number, default: 90 },
    voiceProvider: { type: String, default: "edge" },
    voiceId: { type: String, default: "en-IN-PrabhatNeural" },
    theme: { type: String, default: "midnight-purple" },
    aspectRatio: { type: String, enum: ["16:9", "9:16", "1:1"], default: "16:9" },
    websiteType: { type: String, default: "" },
    extractionMethodsUsed: { type: [String], default: [] },
    extractionConfidence: { type: String, enum: ["high", "medium", "low"], default: "medium" },
    totalItemsReported: { type: Number, default: null },
    totalItemsReportedText: { type: String, default: "" },
    breadcrumbs: { type: [String], default: [] },
    promotionalBanners: { type: [String], default: [] },
    productsCatalogue: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    visualAssets: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    screenshotFilename: { type: String, default: "" },
    factVsInference: {
      extractedFacts: { type: [String], default: [] },
      aiInterpretations: { type: [String], default: [] },
    },
    stageTimings: { type: Schema.Types.Mixed, default: {} },
    robotsAllowed: { type: Boolean, default: true },
    robotsNote: { type: String, default: "" },
    crawlDelayMs: { type: Number, default: 0 },
    jsRenderedHint: { type: Boolean, default: false },
    pagesScanned: { type: Number, default: 0 },
    pagesExtracted: { type: Number, default: 0 },
    pagesFailed: { type: Number, default: 0 },
    duplicateBlocksRemoved: { type: Number, default: 0 },
    tablesExtracted: { type: Number, default: 0 },
    images: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    canonicalUrls: { type: [String], default: [] },
    contactInfo: {
      emails: { type: [String], default: [] },
      phones: { type: [String], default: [] },
    },
    pages: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    companyName: { type: String, default: "" },
    industry: { type: String, default: "" },
    tagline: { type: String, default: "" },
    companySummary: { type: String, default: "" },
    services: { type: [String], default: [] },
    products: { type: [String], default: [] },
    audience: { type: [String], default: [] },
    processes: { type: [String], default: [] },
    keyFindings: { type: [String], default: [] },
    missingInfoWarnings: { type: [String], default: [] },
    conflictingInfo: { type: [String], default: [] },
    structuredProfile: { type: Schema.Types.Mixed, default: null },
    overview: { type: Schema.Types.Mixed, default: null },
    sourceReferences: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    providerUsed: { type: String, default: "" },
    stage: { type: String, default: "validating" },
    stageIndex: { type: Number, default: 1 },
    stageMessage: { type: String, default: "Validating website URL..." },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    cancelled: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["queued", "scanning", "completed", "failed", "cancelled"],
      default: "queued",
      index: true,
    },
    errorMessage: { type: String, default: "" },
  },
  { collection: "genscene_website_scans", timestamps: true }
);

export const WebsiteScan = mongoose.model<IWebsiteScan>("WebsiteScan", WebsiteScanSchema);
