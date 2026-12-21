import mongoose, { Document, Schema, Types } from "mongoose";

export interface IVideoScript extends Document {
  ownerId: Types.ObjectId;
  projectId: Types.ObjectId;
  concept: string;
  openingHook: string;
  fullNarration: string;
  closingCta: string;
  companyOverview?: string;
  sopData?: Record<string, unknown>;
  provider: string;
  modelName: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const VideoScriptSchema = new Schema<IVideoScript>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    concept: { type: String, default: "" },
    openingHook: { type: String, default: "" },
    fullNarration: { type: String, required: true },
    closingCta: { type: String, default: "" },
    companyOverview: { type: String, default: "" },
    sopData: { type: Schema.Types.Mixed, default: null },
    provider: { type: String, default: "gemini" },
    modelName: { type: String, default: "" },
    version: { type: Number, default: 1 },
  },
  { collection: "genscene_video_scripts", timestamps: true }
);

export const VideoScript = mongoose.model<IVideoScript>("VideoScript", VideoScriptSchema);
