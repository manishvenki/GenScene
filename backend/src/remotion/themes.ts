export interface SlideTheme {
  id: string;
  name: string;
  bg: string;
  surface: string;
  surfaceBorder: string;
  primary: string;
  secondary: string;
  accent: string;
  text: string;
  muted: string;
  gridColor: string;
  isLight?: boolean;
}

export const SLIDE_THEMES: Record<string, SlideTheme> = {
  "midnight-purple": {
    id: "midnight-purple",
    name: "Midnight Purple",
    bg: "#090B16",
    surface: "rgba(20, 24, 42, 0.82)",
    surfaceBorder: "rgba(128, 87, 245, 0.32)",
    primary: "#8057F5",
    secondary: "#3A8DFF",
    accent: "#C56AFF",
    text: "#F7F7FC",
    muted: "#969CB3",
    gridColor: "rgba(128, 87, 245, 0.08)",
  },
  "electric-blue": {
    id: "electric-blue",
    name: "Electric Blue",
    bg: "#070D1F",
    surface: "rgba(15, 25, 52, 0.84)",
    surfaceBorder: "rgba(58, 141, 255, 0.32)",
    primary: "#3A8DFF",
    secondary: "#00D4FF",
    accent: "#7C5CFF",
    text: "#F4F8FF",
    muted: "#8FA3C8",
    gridColor: "rgba(58, 141, 255, 0.08)",
  },
  "corporate-slate": {
    id: "corporate-slate",
    name: "Corporate Slate",
    bg: "#0C1017",
    surface: "rgba(22, 27, 38, 0.88)",
    surfaceBorder: "rgba(148, 163, 184, 0.25)",
    primary: "#6366F1",
    secondary: "#38BDF8",
    accent: "#A78BFA",
    text: "#F8FAFC",
    muted: "#94A3B8",
    gridColor: "rgba(148, 163, 184, 0.06)",
  },
  "emerald-tech": {
    id: "emerald-tech",
    name: "Emerald Tech",
    bg: "#061314",
    surface: "rgba(11, 31, 34, 0.84)",
    surfaceBorder: "rgba(16, 185, 129, 0.3)",
    primary: "#10B981",
    secondary: "#06B6D4",
    accent: "#34D399",
    text: "#ECFDF5",
    muted: "#89B0AC",
    gridColor: "rgba(16, 185, 129, 0.07)",
  },
  "clean-light": {
    id: "clean-light",
    name: "Clean Executive",
    bg: "#F5F7FC",
    surface: "rgba(255, 255, 255, 0.94)",
    surfaceBorder: "rgba(99, 102, 241, 0.2)",
    primary: "#5B3FE6",
    secondary: "#2563EB",
    accent: "#9333EA",
    text: "#0F172A",
    muted: "#475569",
    gridColor: "rgba(99, 102, 241, 0.06)",
    isLight: true,
  },
};

export function getTheme(themeId?: string): SlideTheme {
  return SLIDE_THEMES[themeId || "midnight-purple"] || SLIDE_THEMES["midnight-purple"];
}
