import mongoose, { Document, Schema, Types } from "mongoose";

export interface IUserSettings extends Document {
  ownerId: Types.ObjectId;
  defaultVoiceProvider: "edge" | "piper" | "google" | "elevenlabs";
  defaultVoiceId: string;
  defaultLanguage: string;
  defaultResolution: "1920x1080" | "1080x1920" | "1080x1080";
  defaultAspectRatio: "16:9" | "9:16" | "1:1";
  defaultFps: 24 | 25 | 30;
  defaultQuality: "draft" | "standard" | "high";
  defaultTheme: string;
  uiTheme: "midnight" | "obsidian" | "slate";
  defaultSubtitleStyle: {
    fontFamily: string;
    fontSize: number;
    position: "bottom" | "top" | "center";
    textColor: string;
    highlightColor: string;
    backgroundColor: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const UserSettingsSchema = new Schema<IUserSettings>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
    defaultVoiceProvider: { type: String, enum: ["edge", "piper", "google", "elevenlabs"], default: "edge" },
    defaultVoiceId: { type: String, default: "en-IN-PrabhatNeural" },
    defaultLanguage: { type: String, default: "en-IN" },
    defaultResolution: { type: String, enum: ["1920x1080", "1080x1920", "1080x1080"], default: "1920x1080" },
    defaultAspectRatio: { type: String, enum: ["16:9", "9:16", "1:1"], default: "16:9" },
    defaultFps: { type: Number, enum: [24, 25, 30], default: 30 },
    defaultQuality: { type: String, enum: ["draft", "standard", "high"], default: "standard" },
    defaultTheme: { type: String, default: "midnight-purple" },
    uiTheme: { type: String, enum: ["midnight", "obsidian", "slate"], default: "midnight" },
    defaultSubtitleStyle: {
      fontFamily: { type: String, default: "Inter" },
      fontSize: { type: Number, default: 34 },
      position: { type: String, enum: ["bottom", "top", "center"], default: "bottom" },
      textColor: { type: String, default: "#F7F7FC" },
      highlightColor: { type: String, default: "#C56AFF" },
      backgroundColor: { type: String, default: "rgba(9,11,22,0.78)" },
    },
  },
  { collection: "genscene_user_settings", timestamps: true }
);

export const UserSettings = mongoose.model<IUserSettings>("UserSettings", UserSettingsSchema);
