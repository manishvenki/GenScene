import mongoose from "mongoose";
import { env } from "./env";

let connectionState: "disconnected" | "connecting" | "connected" | "error" = "disconnected";
let lastError = "";

export async function connectDB(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    connectionState = "connected";
    return;
  }
  connectionState = "connecting";
  mongoose.set("strictQuery", true);

  mongoose.connection.on("connected", () => {
    connectionState = "connected";
    lastError = "";
  });
  mongoose.connection.on("error", (err) => {
    connectionState = "error";
    lastError = err.message;
  });
  mongoose.connection.on("disconnected", () => {
    connectionState = "disconnected";
  });

  await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 12000,
    maxPoolSize: 10,
  });
  connectionState = "connected";
}

export function getDbStatus() {
  const ready = mongoose.connection.readyState;
  return {
    state: ready === 1 ? "connected" : connectionState,
    readyState: ready,
    dbName: mongoose.connection.name || null,
    host: mongoose.connection.host || null,
    error: lastError || null,
  };
}
