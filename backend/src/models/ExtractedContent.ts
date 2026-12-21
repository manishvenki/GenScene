import mongoose, { Document, Schema, Types } from "mongoose";

export interface IExtractedContent extends Document {
  ownerId: Types.ObjectId;
  projectId?: Types.ObjectId;
  sourceDocumentId?: Types.ObjectId;
  websiteScanId?: Types.ObjectId;
  sourceType: "document" | "website" | "text";
  fileType?: string;
  title: string;
  metadata: Record<string, unknown>;
  sections: unknown[];
  worksheets: unknown[];
  headings: unknown[];
  tables: unknown[];
  chartRecommendations: unknown[];
  recommendations: string[];
  summaryStats: Record<string, unknown>;
  fullText: string;
  editedOverview?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ExtractedContentSchema = new Schema<IExtractedContent>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", index: true },
    sourceDocumentId: { type: Schema.Types.ObjectId, ref: "SourceDocument" },
    websiteScanId: { type: Schema.Types.ObjectId, ref: "WebsiteScan" },
    sourceType: { type: String, enum: ["document", "website", "text"], required: true },
    fileType: { type: String, default: "" },
    title: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    sections: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    worksheets: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    headings: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    tables: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    chartRecommendations: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    recommendations: { type: [String], default: [] },
    summaryStats: { type: Schema.Types.Mixed, default: {} },
    fullText: { type: String, default: "" },
    editedOverview: { type: String, default: "" },
  },
  { collection: "genscene_extracted_contents", timestamps: true }
);

export const ExtractedContent = mongoose.model<IExtractedContent>("ExtractedContent", ExtractedContentSchema);
