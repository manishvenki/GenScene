import mongoose, { Document, Schema, Types } from "mongoose";

export interface ISourceDocument extends Document {
  ownerId: Types.ObjectId;
  projectId?: Types.ObjectId;
  originalName: string;
  storedFilename: string;
  storagePath: string;
  mimeType: string;
  fileExt: string;
  sizeBytes: number;
  status: "uploaded" | "extracting" | "extracted" | "failed";
  extractionMode?: string;
  summaryStats?: Record<string, unknown>;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SourceDocumentSchema = new Schema<ISourceDocument>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", index: true },
    originalName: { type: String, required: true },
    storedFilename: { type: String, required: true },
    storagePath: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileExt: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    status: { type: String, enum: ["uploaded", "extracting", "extracted", "failed"], default: "uploaded" },
    extractionMode: { type: String, default: "complete_overview" },
    summaryStats: { type: Schema.Types.Mixed, default: {} },
    errorMessage: { type: String, default: "" },
  },
  { collection: "genscene_source_documents", timestamps: true }
);

export const SourceDocument = mongoose.model<ISourceDocument>("SourceDocument", SourceDocumentSchema);
