import mongoose, { Document, Schema, Types } from "mongoose";

export interface ISubtitleCue {
  id: number;
  start: number;
  end: number;
  text: string;
  words?: Array<{ word: string; start: number; end: number }>;
}

export interface ISubtitle extends Document {
  ownerId: Types.ObjectId;
  projectId: Types.ObjectId;
  language: string;
  source: "tts" | "whisper" | "groq-whisper" | "manual";
  cues: ISubtitleCue[];
  srtPath?: string;
  vttPath?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SubtitleSchema = new Schema<ISubtitle>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    language: { type: String, default: "en" },
    source: { type: String, enum: ["tts", "whisper", "groq-whisper", "manual"], default: "tts" },
    cues: { type: [Schema.Types.Mixed] as unknown as [], default: [] },
    srtPath: { type: String, default: "" },
    vttPath: { type: String, default: "" },
  },
  { collection: "genscene_subtitles", timestamps: true }
);

export const Subtitle = mongoose.model<ISubtitle>("Subtitle", SubtitleSchema);
