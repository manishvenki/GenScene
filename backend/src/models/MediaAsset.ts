import mongoose, { Document, Schema, Types } from "mongoose";

export interface IMediaAsset extends Document {
  ownerId: Types.ObjectId;
  projectId?: Types.ObjectId;
  name: string;
  folder: string;
  assetType: "image" | "video" | "audio" | "logo" | "document";
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  usageRights: string;
  durationSec?: number;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const MediaAssetSchema = new Schema<IMediaAsset>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project" },
    name: { type: String, required: true },
    folder: { type: String, default: "General" },
    assetType: { type: String, enum: ["image", "video", "audio", "logo", "document"], required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    storagePath: { type: String, required: true },
    usageRights: { type: String, default: "User uploaded / verified rights" },
    durationSec: { type: Number, default: 0 },
    tags: { type: [String], default: [] },
  },
  { collection: "genscene_media_assets", timestamps: true }
);

export const MediaAsset = mongoose.model<IMediaAsset>("MediaAsset", MediaAssetSchema);
