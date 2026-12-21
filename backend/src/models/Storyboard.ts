import mongoose, { Document, Schema, Types } from "mongoose";

export interface IStoryboard extends Document {
  ownerId: Types.ObjectId;
  projectId: Types.ObjectId;
  scriptId?: Types.ObjectId;
  title: string;
  totalEstimatedSec: number;
  sceneCount: number;
  theme: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const StoryboardSchema = new Schema<IStoryboard>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    scriptId: { type: Schema.Types.ObjectId, ref: "VideoScript" },
    title: { type: String, required: true },
    totalEstimatedSec: { type: Number, default: 0 },
    sceneCount: { type: Number, default: 0 },
    theme: { type: String, default: "midnight-purple" },
    version: { type: Number, default: 1 },
  },
  { collection: "genscene_storyboards", timestamps: true }
);

export const Storyboard = mongoose.model<IStoryboard>("Storyboard", StoryboardSchema);
