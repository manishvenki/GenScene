import mongoose, { Document, Schema, Types } from "mongoose";

export interface IWebsiteScan extends Document {
  ownerId: Types.ObjectId;
  projectId?: Types.ObjectId;
  url: string;
  domain: string;
  maxPages: number;
  maxDepth: number;
  robotsAllowed: boolean;
  robotsNote: string;
  pagesScanned: number;
  pagesExtracted: number;
  pages: Array<{
    url: string;
    title: string;
    headings: string[];
    description: string;
    textExcerpt: string;
    wordCount: number;
    status: "ok" | "blocked" | "error";
    error?: string;
  }>;
  companyName?: string;
  companySummary?: string;
  services: string[];
  products: string[];
  audience: string[];
  processes: string[];
  keyFindings: string[];
  missingInfoWarnings: string[];
  status: "scanning" | "completed" | "failed";
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WebsiteScanSchema = new Schema<IWebsiteScan>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", index: true },
    url: { type: String, required: true },
    domain: { type: String, required: true },
    maxPages: { type: Number, default: 6 },
    maxDepth: { type: Number, default: 2 },
    robotsAllowed: { type: Boolean, default: true },
    robotsNote: { type: String, default: "" },
    pagesScanned: { type: Number, default: 0 },
    pagesExtracted: { type: Number, default: 0 },
    pages: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    companyName: { type: String, default: "" },
    companySummary: { type: String, default: "" },
    services: { type: [String], default: [] },
    products: { type: [String], default: [] },
    audience: { type: [String], default: [] },
    processes: { type: [String], default: [] },
    keyFindings: { type: [String], default: [] },
    missingInfoWarnings: { type: [String], default: [] },
    status: { type: String, enum: ["scanning", "completed", "failed"], default: "scanning" },
    errorMessage: { type: String, default: "" },
  },
  { collection: "genscene_website_scans", timestamps: true }
);

export const WebsiteScan = mongoose.model<IWebsiteScan>("WebsiteScan", WebsiteScanSchema);
