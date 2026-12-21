import mongoose, { Document, Schema } from "mongoose";

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: "admin" | "creator" | "viewer";
  avatarUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["admin", "creator", "viewer"], default: "creator" },
    avatarUrl: { type: String, default: "" },
  },
  { collection: "genscene_users", timestamps: true }
);

export const User = mongoose.model<IUser>("User", UserSchema);
