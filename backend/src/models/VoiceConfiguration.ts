import mongoose, { Document, Schema, Types } from "mongoose";

export interface IVoiceConfiguration extends Document {
  ownerId: Types.ObjectId;
  projectId?: Types.ObjectId;
  name: string;
  provider: "edge" | "piper" | "google" | "elevenlabs";
  voiceId: string;
  language: string;
  accent: string;
  gender: string;
  style: string;
  rate: number;
  pitch: number;
  stability: number;
  isDefault: boolean;
  previewAudioPath?: string;
  createdAt: Date;
  updatedAt: Date;
}

const VoiceConfigurationSchema = new Schema<IVoiceConfiguration>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project" },
    name: { type: String, required: true },
    provider: { type: String, enum: ["edge", "piper", "google", "elevenlabs"], required: true },
    voiceId: { type: String, required: true },
    language: { type: String, default: "en-IN" },
    accent: { type: String, default: "Indian" },
    gender: { type: String, default: "Neutral" },
    style: { type: String, default: "Professional Corporate" },
    rate: { type: Number, default: 1.0, min: 0.5, max: 2.0 },
    pitch: { type: Number, default: 0, min: -20, max: 20 },
    stability: { type: Number, default: 0.75, min: 0, max: 1 },
    isDefault: { type: Boolean, default: false },
    previewAudioPath: { type: String, default: "" },
  },
  { collection: "genscene_voice_configs", timestamps: true }
);

export const VoiceConfiguration = mongoose.model<IVoiceConfiguration>("VoiceConfiguration", VoiceConfigurationSchema);
