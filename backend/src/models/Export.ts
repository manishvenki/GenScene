import mongoose, { Document, Schema, Types } from "mongoose";

export interface IExport extends Document {
  ownerId: Types.ObjectId;
  projectId: Types.ObjectId;
  renderJobId?: Types.ObjectId;
  projectTitle: string;
  mp4Path: string;
  srtPath?: string;
  vttPath?: string;
  thumbnailPath?: string;
  resolution: string;
  aspectRatio: string;
  fps: number;
  durationSec: number;
  fileSizeBytes: number;
  videoCodec: string;
  audioCodec?: string;
  verified: boolean;
  ffprobeSummary: Record<string, unknown>;
  status: "completed" | "failed";
  createdAt: Date;
  updatedAt: Date;
}

const ExportSchema = new Schema<IExport>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    renderJobId: { type: Schema.Types.ObjectId, ref: "RenderJob" },
    projectTitle: { type: String, required: true },
    mp4Path: { type: String, required: true },
    srtPath: { type: String, default: "" },
    vttPath: { type: String, default: "" },
    thumbnailPath: { type: String, default: "" },
    resolution: { type: String, required: true },
    aspectRatio: { type: String, required: true },
    fps: { type: Number, default: 30 },
    durationSec: { type: Number, required: true },
    fileSizeBytes: { type: Number, required: true },
    videoCodec: { type: String, default: "h264" },
    audioCodec: { type: String, default: "" },
    verified: { type: Boolean, default: false },
    ffprobeSummary: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ["completed", "failed"], default: "completed" },
  },
  { collection: "genscene_exports", timestamps: true }
);

export const Export = mongoose.model<IExport>("Export", ExportSchema);
