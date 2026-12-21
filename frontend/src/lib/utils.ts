import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export const SLIDE_THEMES = [
  { id: "midnight-purple", name: "Midnight Purple", bg: "#090B16", primary: "#8057F5", secondary: "#3A8DFF", accent: "#C56AFF", text: "#F7F7FC" },
  { id: "electric-blue", name: "Electric Blue", bg: "#070D1F", primary: "#3A8DFF", secondary: "#00D4FF", accent: "#7C5CFF", text: "#F4F8FF" },
  { id: "corporate-slate", name: "Corporate Slate", bg: "#0C1017", primary: "#6366F1", secondary: "#38BDF8", accent: "#A78BFA", text: "#F8FAFC" },
  { id: "emerald-tech", name: "Emerald Tech", bg: "#061314", primary: "#10B981", secondary: "#06B6D4", accent: "#34D399", text: "#ECFDF5" },
  { id: "clean-light", name: "Clean Executive", bg: "#F5F7FC", primary: "#5B3FE6", secondary: "#2563EB", accent: "#9333EA", text: "#0F172A" },
];

export const VIDEO_CATEGORIES = [
  "Corporate overview",
  "Company introduction",
  "Product explanation",
  "Educational video",
  "Technical tutorial",
  "SOP training",
  "Employee onboarding",
  "Business presentation",
  "Data explanation",
  "Marketing video",
  "Social media reel",
  "Project demonstration",
  "News-style explainer",
  "Documentary-style explainer",
];
