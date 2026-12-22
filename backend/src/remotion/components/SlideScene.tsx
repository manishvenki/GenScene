import React from "react";
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { SlideTheme } from "../themes";

export interface RemotionSceneData {
  id: string;
  order: number;
  title: string;
  subtitle?: string;
  layout: string;
  bullets: string[];
  narration: string;
  badge?: string;
  lowerThird?: string;
  logoText?: string;
  transition?: string;
  animation?: string;
  durationSec: number;
  startSec: number;
  accentColor?: string;
  backgroundColor?: string;
  textColor?: string;
  chartData?: Array<{ label: string; value: number }>;
  processSteps?: Array<{ step: number; title: string; detail: string }>;
  checklistItems?: string[];
  warningText?: string;
  imageUrl?: string;
  productMeta?: {
    name?: string;
    brand?: string;
    currentPrice?: number | null;
    originalPrice?: number | null;
    currency?: string;
    discountText?: string;
    availability?: string;
    sku?: string;
    productUrl?: string;
  };
}

export interface SubtitleCueData {
  id: number;
  start: number;
  end: number;
  text: string;
  words?: Array<{ word: string; start: number; end: number }>;
}

export interface SubtitleStyleData {
  fontFamily?: string;
  fontSize?: number;
  position?: "bottom" | "top" | "center";
  textColor?: string;
  highlightColor?: string;
  backgroundColor?: string;
  outlineColor?: string;
  animation?: "none" | "fade" | "word-highlight";
  safeMarginPx?: number;
}

interface SlideSceneProps {
  scene: RemotionSceneData;
  theme: SlideTheme;
  sceneIndex: number;
  totalScenes: number;
  disclaimer?: string;
}

const calcAdaptiveTitleSize = (text: string, base: number, min: number): number => {
  const len = (text || "").trim().length;
  if (len > 82) return Math.max(min, Math.round(base * 0.72));
  if (len > 62) return Math.max(min, Math.round(base * 0.8));
  if (len > 44) return Math.max(min, Math.round(base * 0.88));
  return base;
};

const clampStyle = (lines: number): React.CSSProperties => ({
  display: "-webkit-box",
  WebkitLineClamp: lines,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
});

export const SlideScene: React.FC<SlideSceneProps> = ({ scene, theme, sceneIndex, totalScenes, disclaimer }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();

  const isPortrait = height > width;
  const isSquare = height === width;
  const scaleFactor = Math.min(width, height) / 1080;

  const primary = scene.accentColor || theme.primary;
  const bg = scene.backgroundColor || theme.bg;
  const textCol = scene.textColor || theme.text;

  // Transition in/out
  const fadeOutStart = Math.max(10, durationInFrames - Math.round(fps * 0.45));
  const enterProgress = spring({ frame, fps, config: { damping: 18, stiffness: 120, mass: 0.9 } });
  const exitOpacity = interpolate(frame, [fadeOutStart, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const enterOpacity = interpolate(frame, [0, Math.round(fps * 0.35)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const transition = scene.transition || "fade";
  let containerTransform = "none";
  if (transition === "slide") {
    const tx = interpolate(enterProgress, [0, 1], [60, 0]);
    containerTransform = `translateX(${tx}px)`;
  } else if (transition === "zoom") {
    const sc = interpolate(enterProgress, [0, 1], [0.93, 1]);
    containerTransform = `scale(${sc})`;
  }

  // Ambient moving orb drift
  const driftX = Math.sin(frame / (fps * 3.5)) * 45;
  const driftY = Math.cos(frame / (fps * 4.2)) * 32;

  const hasLowerThird = Boolean(scene.lowerThird && scene.lowerThird.trim());
  const padX = Math.round((isPortrait ? 64 : isSquare ? 68 : 104) * scaleFactor);
  const padTop = Math.round((isPortrait ? 108 : isSquare ? 82 : 88) * scaleFactor);
  const padBottom = Math.round(
    (isPortrait ? (hasLowerThird ? 260 : 220) : isSquare ? (hasLowerThird ? 186 : 152) : hasLowerThird ? 184 : 150) *
      scaleFactor
  );

  const isHero = scene.layout === "cover" || scene.layout === "closing";
  const baseTitleSize = Math.round((isHero ? (isSquare ? 56 : 66) : isSquare ? 40 : 48) * scaleFactor);
  const titleSize = calcAdaptiveTitleSize(scene.title, baseTitleSize, Math.round((isHero ? 38 : 30) * scaleFactor));
  const subtitleSize = Math.round((isHero ? (isSquare ? 24 : 27) : isSquare ? 19 : 22) * scaleFactor);
  const bodySize = Math.round((isSquare ? 19 : 22) * scaleFactor);

  const renderContent = () => {
    switch (scene.layout) {
      case "cover":
      case "closing":
        return (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              height: "100%",
              minHeight: 0,
              overflow: "hidden",
              padding: `0 ${Math.round(padX * 0.4)}px`,
            }}
          >
            {scene.imageUrl && (
              <div
                style={{
                  width: (isPortrait ? 340 : 280) * scaleFactor,
                  height: (isPortrait ? 240 : 180) * scaleFactor,
                  borderRadius: 20 * scaleFactor,
                  overflow: "hidden",
                  background: "rgba(255,255,255,0.06)",
                  border: `1px solid ${theme.surfaceBorder}`,
                  padding: 12 * scaleFactor,
                  marginBottom: 24 * scaleFactor,
                  flexShrink: 0,
                  opacity: enterProgress,
                }}
              >
                <Img
                  src={scene.imageUrl}
                  style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", borderRadius: 12 * scaleFactor }}
                />
              </div>
            )}
            {scene.badge && (
              <div
                style={{
                  padding: `${8 * scaleFactor}px ${22 * scaleFactor}px`,
                  borderRadius: 999,
                  background: `linear-gradient(90deg, ${primary}33, ${theme.secondary}33)`,
                  border: `1px solid ${primary}77`,
                  color: theme.accent,
                  fontSize: 16 * scaleFactor,
                  fontWeight: 600,
                  letterSpacing: 2.2,
                  textTransform: "uppercase",
                  marginBottom: 28 * scaleFactor,
                  opacity: enterProgress,
                }}
              >
                {scene.badge}
              </div>
            )}
            <h1
              style={{
                fontSize: titleSize,
                fontWeight: 800,
                lineHeight: 1.12,
                color: textCol,
                margin: 0,
                maxWidth: isPortrait ? "100%" : "86%",
                transform: `translateY(${interpolate(enterProgress, [0, 1], [32, 0])}px)`,
                opacity: enterProgress,
              }}
            >
              {scene.title}
            </h1>
            <div
              style={{
                width: interpolate(enterProgress, [0, 1], [0, 120 * scaleFactor]),
                height: 5 * scaleFactor,
                borderRadius: 4,
                background: `linear-gradient(90deg, ${primary}, ${theme.secondary}, ${theme.accent})`,
                margin: `${28 * scaleFactor}px 0`,
              }}
            />
            {scene.subtitle && (
              <p
                style={{
                  fontSize: subtitleSize,
                  color: theme.muted,
                  lineHeight: 1.45,
                  maxWidth: "74%",
                  margin: 0,
                  opacity: interpolate(frame, [10, 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                }}
              >
                {scene.subtitle}
              </p>
            )}
            {scene.bullets?.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 14 * scaleFactor,
                  justifyContent: "center",
                  marginTop: 34 * scaleFactor,
                }}
              >
                {scene.bullets.slice(0, 4).map((b, i) => (
                  <div
                    key={i}
                    style={{
                      padding: `${10 * scaleFactor}px ${20 * scaleFactor}px`,
                      borderRadius: 12 * scaleFactor,
                      background: theme.surface,
                      border: `1px solid ${theme.surfaceBorder}`,
                      color: textCol,
                      fontSize: 18 * scaleFactor,
                      fontWeight: 500,
                      opacity: interpolate(frame, [14 + i * 5, 28 + i * 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                    }}
                  >
                    {b}
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case "process-flow": {
        const steps =
          scene.processSteps && scene.processSteps.length > 0
            ? scene.processSteps
            : scene.bullets.map((b, idx) => {
                const [t, ...rest] = b.split(":");
                return { step: idx + 1, title: t.trim(), detail: rest.join(":").trim() };
              });
        return (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", gap: 36 * scaleFactor }}>
            <SlideHeader scene={scene} theme={theme} primary={primary} textCol={textCol} titleSize={titleSize} subtitleSize={subtitleSize} scaleFactor={scaleFactor} />
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isPortrait ? "1fr" : `repeat(${Math.min(Math.max(steps.length, 2), 3)}, 1fr)`,
                gap: 22 * scaleFactor,
              }}
            >
              {steps.slice(0, 6).map((st, idx) => {
                const itemProgress = spring({ frame: Math.max(0, frame - idx * 6), fps, config: { damping: 16 } });
                return (
                  <div
                    key={idx}
                    style={{
                      background: theme.surface,
                      border: `1px solid ${theme.surfaceBorder}`,
                      borderRadius: 18 * scaleFactor,
                      padding: `${24 * scaleFactor}px ${26 * scaleFactor}px`,
                      transform: `translateY(${interpolate(itemProgress, [0, 1], [28, 0])}px)`,
                      opacity: itemProgress,
                      boxShadow: `0 12px 32px rgba(0,0,0,0.28)`,
                    }}
                  >
                    <div
                      style={{
                        width: 44 * scaleFactor,
                        height: 44 * scaleFactor,
                        borderRadius: 12 * scaleFactor,
                        background: `linear-gradient(135deg, ${primary}, ${theme.secondary})`,
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 800,
                        fontSize: 20 * scaleFactor,
                        marginBottom: 14 * scaleFactor,
                      }}
                    >
                      {String(st.step || idx + 1).padStart(2, "0")}
                    </div>
                    <div style={{ fontSize: 22 * scaleFactor, fontWeight: 700, color: textCol, marginBottom: 8 * scaleFactor }}>
                      {st.title}
                    </div>
                    {st.detail && (
                      <div style={{ fontSize: 17 * scaleFactor, color: theme.muted, lineHeight: 1.4 }}>
                        {st.detail}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      case "cards":
      case "agenda": {
        const items = scene.bullets.slice(0, 6);
        return (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", gap: 32 * scaleFactor }}>
            <SlideHeader scene={scene} theme={theme} primary={primary} textCol={textCol} titleSize={titleSize} subtitleSize={subtitleSize} scaleFactor={scaleFactor} />
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isPortrait ? "1fr" : items.length <= 2 ? "repeat(2, 1fr)" : "repeat(2, 1fr)",
                gap: 20 * scaleFactor,
              }}
            >
              {items.map((item, idx) => {
                const p = spring({ frame: Math.max(0, frame - idx * 5), fps, config: { damping: 16 } });
                return (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 18 * scaleFactor,
                      background: theme.surface,
                      border: `1px solid ${theme.surfaceBorder}`,
                      borderRadius: 16 * scaleFactor,
                      padding: `${22 * scaleFactor}px ${24 * scaleFactor}px`,
                      transform: `translateY(${interpolate(p, [0, 1], [22, 0])}px)`,
                      opacity: p,
                    }}
                  >
                    <div
                      style={{
                        minWidth: 38 * scaleFactor,
                        height: 38 * scaleFactor,
                        borderRadius: 10 * scaleFactor,
                        background: `${primary}28`,
                        border: `1px solid ${primary}66`,
                        color: theme.accent,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 700,
                        fontSize: 17 * scaleFactor,
                      }}
                    >
                      {idx + 1}
                    </div>
                    <div style={{ fontSize: bodySize, color: textCol, lineHeight: 1.4, fontWeight: 500 }}>
                      {item}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      case "chart": {
        const chartItems =
          scene.chartData && scene.chartData.length > 0
            ? scene.chartData
            : [
                { label: "Phase 1", value: 30 },
                { label: "Phase 2", value: 55 },
                { label: "Phase 3", value: 78 },
                { label: "Phase 4", value: 92 },
              ];
        const maxVal = Math.max(...chartItems.map((c) => c.value), 1);
        return (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", gap: 34 * scaleFactor }}>
            <SlideHeader scene={scene} theme={theme} primary={primary} textCol={textCol} titleSize={titleSize} subtitleSize={subtitleSize} scaleFactor={scaleFactor} />
            <div
              style={{
                background: theme.surface,
                border: `1px solid ${theme.surfaceBorder}`,
                borderRadius: 20 * scaleFactor,
                padding: `${32 * scaleFactor}px ${36 * scaleFactor}px`,
                display: "flex",
                flexDirection: "column",
                gap: 20 * scaleFactor,
              }}
            >
              {chartItems.slice(0, 6).map((item, idx) => {
                const barProg = interpolate(frame, [idx * 6, idx * 6 + 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
                const pct = (item.value / maxVal) * 100 * barProg;
                return (
                  <div key={idx} style={{ display: "flex", alignItems: "center", gap: 20 * scaleFactor }}>
                    <div style={{ width: 220 * scaleFactor, fontSize: 20 * scaleFactor, color: textCol, fontWeight: 600 }}>
                      {item.label}
                    </div>
                    <div style={{ flex: 1, height: 28 * scaleFactor, background: "rgba(255,255,255,0.06)", borderRadius: 999, overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${pct}%`,
                          height: "100%",
                          borderRadius: 999,
                          background: `linear-gradient(90deg, ${primary}, ${theme.secondary})`,
                        }}
                      />
                    </div>
                    <div style={{ width: 90 * scaleFactor, textAlign: "right", fontSize: 20 * scaleFactor, fontWeight: 700, color: theme.accent }}>
                      {Math.round(item.value * barProg)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      case "checklist":
      case "sop-step": {
        const checks = scene.checklistItems?.length ? scene.checklistItems : scene.bullets;
        return (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", gap: 30 * scaleFactor }}>
            <SlideHeader scene={scene} theme={theme} primary={primary} textCol={textCol} titleSize={titleSize} subtitleSize={subtitleSize} scaleFactor={scaleFactor} />
            <div style={{ display: "flex", flexDirection: "column", gap: 16 * scaleFactor }}>
              {checks.slice(0, 7).map((item, idx) => {
                const p = spring({ frame: Math.max(0, frame - idx * 6), fps, config: { damping: 16 } });
                return (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 18 * scaleFactor,
                      padding: `${18 * scaleFactor}px ${24 * scaleFactor}px`,
                      borderRadius: 14 * scaleFactor,
                      background: theme.surface,
                      border: `1px solid ${theme.surfaceBorder}`,
                      transform: `translateX(${interpolate(p, [0, 1], [-28, 0])}px)`,
                      opacity: p,
                    }}
                  >
                    <div
                      style={{
                        width: 34 * scaleFactor,
                        height: 34 * scaleFactor,
                        borderRadius: 999,
                        background: scene.layout === "checklist" ? "#10B98128" : `${primary}33`,
                        border: `2px solid ${scene.layout === "checklist" ? "#10B981" : primary}`,
                        color: scene.layout === "checklist" ? "#34D399" : theme.accent,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 800,
                        fontSize: 18 * scaleFactor,
                      }}
                    >
                      {scene.layout === "checklist" ? "✓" : idx + 1}
                    </div>
                    <span style={{ fontSize: bodySize, color: textCol, fontWeight: 500 }}>{item}</span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      case "product-showcase": {
        const pm = scene.productMeta || {};
        const currencySym = pm.currency === "INR" ? "₹" : pm.currency === "USD" ? "$" : pm.currency === "EUR" ? "€" : pm.currency === "GBP" ? "£" : (pm.currency ? `${pm.currency} ` : "");
        const hasPrice = pm.currentPrice !== undefined && pm.currentPrice !== null;
        const stacked = isPortrait || isSquare;
        const pTitleSize = calcAdaptiveTitleSize(
          scene.title,
          Math.round((isSquare ? 36 : 44) * scaleFactor),
          Math.round((isSquare ? 26 : 30) * scaleFactor)
        );
        return (
          <div
            style={{
              display: "flex",
              flexDirection: stacked ? "column" : "row",
              gap: (stacked ? (isSquare ? 28 : 40) : 52) * scaleFactor,
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              height: "100%",
              minHeight: 0,
              minWidth: 0,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                flex: stacked ? `0 0 ${isPortrait ? "48%" : "47%"}` : "0 0 46%",
                width: stacked ? "100%" : undefined,
                height: stacked ? undefined : "100%",
                maxHeight: stacked ? (isPortrait ? "48%" : "47%") : "100%",
                minHeight: 0,
                minWidth: 0,
                background: "#ffffff",
                borderRadius: 24 * scaleFactor,
                padding: (isSquare ? 20 : 28) * scaleFactor,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                boxShadow: `0 24px 64px rgba(0,0,0,0.42)`,
                transform: `scale(${interpolate(enterProgress, [0, 1], [0.94, 1])})`,
                opacity: enterProgress,
                boxSizing: "border-box",
              }}
            >
              {scene.imageUrl ? (
                <Img
                  src={scene.imageUrl}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    objectPosition: "center",
                    borderRadius: 12 * scaleFactor,
                    display: "block",
                  }}
                />
              ) : (
                <div style={{ color: "#475569", fontSize: 22 * scaleFactor, fontWeight: 600, textAlign: "center" }}>
                  {scene.title}
                </div>
              )}
            </div>

            <div
              style={{
                flex: "1 1 0%",
                minWidth: 0,
                minHeight: 0,
                maxHeight: "100%",
                width: stacked ? "100%" : undefined,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: (isSquare ? 14 : 20) * scaleFactor,
                overflow: "hidden",
              }}
            >
              <SlideHeader
                scene={scene}
                theme={theme}
                primary={primary}
                textCol={textCol}
                titleSize={pTitleSize}
                subtitleSize={subtitleSize}
                scaleFactor={scaleFactor}
                titleMaxLines={isSquare ? 2 : 3}
              />

              {hasPrice && (
                <div style={{ display: "flex", alignItems: "baseline", gap: 16 * scaleFactor, flexWrap: "wrap" }}>
                  <span style={{ fontSize: (isSquare ? 42 : 52) * scaleFactor, fontWeight: 800, color: theme.accent, lineHeight: 1.05 }}>
                    {currencySym}{Number(pm.currentPrice).toLocaleString("en-IN")}
                  </span>
                  {pm.originalPrice && pm.originalPrice > Number(pm.currentPrice) && (
                    <span style={{ fontSize: (isSquare ? 22 : 26) * scaleFactor, color: theme.muted, textDecoration: "line-through" }}>
                      {currencySym}{Number(pm.originalPrice).toLocaleString("en-IN")}
                    </span>
                  )}
                  {pm.discountText && (
                    <span
                      style={{
                        padding: `${6 * scaleFactor}px ${14 * scaleFactor}px`,
                        borderRadius: 999,
                        background: "rgba(16,185,129,0.18)",
                        border: "1px solid rgba(16,185,129,0.5)",
                        color: "#34D399",
                        fontSize: (isSquare ? 15 : 18) * scaleFactor,
                        fontWeight: 700,
                      }}
                    >
                      {pm.discountText}
                    </span>
                  )}
                </div>
              )}

              {pm.availability && (
                <div style={{ fontSize: (isSquare ? 16 : 18) * scaleFactor, color: pm.availability === "InStock" ? "#34D399" : "#FBBF24", fontWeight: 600 }}>
                  ● {pm.availability === "InStock" ? "In Stock" : pm.availability}
                  {pm.sku ? `  ·  SKU: ${pm.sku}` : ""}
                </div>
              )}

              {scene.bullets?.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: (isSquare ? 8 : 12) * scaleFactor, minHeight: 0, overflow: "hidden" }}>
                  {scene.bullets.slice(0, isSquare ? 3 : 4).map((b, idx) => (
                    <div key={idx} style={{ display: "flex", alignItems: "flex-start", gap: 12 * scaleFactor, minWidth: 0 }}>
                      <div style={{ width: 9 * scaleFactor, height: 9 * scaleFactor, borderRadius: 999, marginTop: 10 * scaleFactor, background: primary, flexShrink: 0 }} />
                      <span style={{ fontSize: (isSquare ? 18 : 21) * scaleFactor, color: textCol, lineHeight: 1.38, ...clampStyle(2) }}>{b}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      }

      case "warning": {
        return (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", gap: 30 * scaleFactor }}>
            <SlideHeader scene={scene} theme={theme} primary="#F59E0B" textCol={textCol} titleSize={titleSize} subtitleSize={subtitleSize} scaleFactor={scaleFactor} />
            <div
              style={{
                background: "rgba(245, 158, 11, 0.12)",
                border: "2px solid rgba(245, 158, 11, 0.65)",
                borderRadius: 20 * scaleFactor,
                padding: `${32 * scaleFactor}px ${38 * scaleFactor}px`,
                transform: `scale(${interpolate(enterProgress, [0, 1], [0.95, 1])})`,
                opacity: enterProgress,
              }}
            >
              <div style={{ fontSize: 22 * scaleFactor, fontWeight: 800, color: "#FBBF24", marginBottom: 14 * scaleFactor, letterSpacing: 1.5 }}>
                ⚠ CRITICAL REQUIREMENT
              </div>
              <div style={{ fontSize: 28 * scaleFactor, color: textCol, lineHeight: 1.45, fontWeight: 600 }}>
                {scene.warningText || scene.bullets[0] || scene.narration}
              </div>
            </div>
          </div>
        );
      }

      default: {
        // title-bullets / split / quote
        const hasImg = Boolean(scene.imageUrl);
        const showRightPanel = (!isPortrait && !isSquare && scene.layout === "split") || (hasImg && !isPortrait && !isSquare);
        const stackedImage = hasImg && (isPortrait || isSquare);
        return (
          <div
            style={{
              display: "flex",
              flexDirection: stackedImage ? "column" : "row",
              gap: 44 * scaleFactor,
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              minHeight: 0,
              overflow: "hidden",
            }}
          >
            {stackedImage && (
              <div
                style={{
                  flex: "0 0 42%",
                  width: "100%",
                  minHeight: 0,
                  borderRadius: 20 * scaleFactor,
                  background: "rgba(255,255,255,0.06)",
                  border: `1px solid ${theme.surfaceBorder}`,
                  padding: 16 * scaleFactor,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                <Img
                  src={scene.imageUrl!}
                  style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", borderRadius: 12 * scaleFactor }}
                />
              </div>
            )}
            <div style={{ flex: "1 1 0%", minWidth: 0, minHeight: 0, maxHeight: "100%", display: "flex", flexDirection: "column", justifyContent: "center", gap: 26 * scaleFactor, overflow: "hidden" }}>
              <SlideHeader scene={scene} theme={theme} primary={primary} textCol={textCol} titleSize={titleSize} subtitleSize={subtitleSize} scaleFactor={scaleFactor} />
              <div style={{ display: "flex", flexDirection: "column", gap: 16 * scaleFactor, minHeight: 0, overflow: "hidden" }}>
                {scene.bullets.slice(0, 6).map((b, idx) => {
                  const p = spring({ frame: Math.max(0, frame - idx * 6), fps, config: { damping: 18 } });
                  return (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 16 * scaleFactor,
                        opacity: p,
                        transform: `translateY(${interpolate(p, [0, 1], [18, 0])}px)`,
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          width: 12 * scaleFactor,
                          height: 12 * scaleFactor,
                          borderRadius: 999,
                          marginTop: 10 * scaleFactor,
                          background: `linear-gradient(135deg, ${primary}, ${theme.accent})`,
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ fontSize: bodySize, color: textCol, lineHeight: 1.42, fontWeight: 500, ...clampStyle(2) }}>{b}</div>
                    </div>
                  );
                })}
              </div>
            </div>
            {showRightPanel && (
              hasImg ? (
                <div
                  style={{
                    flex: "0 0 42%",
                    height: "100%",
                    maxHeight: "100%",
                    minHeight: 0,
                    minWidth: 0,
                    background: "#ffffff",
                    borderRadius: 24 * scaleFactor,
                    padding: 24 * scaleFactor,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    boxShadow: `0 20px 60px rgba(0,0,0,0.36)`,
                    boxSizing: "border-box",
                  }}
                >
                  <Img
                    src={scene.imageUrl!}
                    style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", borderRadius: 12 * scaleFactor }}
                  />
                </div>
              ) : (
                <div
                  style={{
                    flex: "0 0 40%",
                    background: theme.surface,
                    border: `1px solid ${theme.surfaceBorder}`,
                    borderRadius: 24 * scaleFactor,
                    padding: `${38 * scaleFactor}px`,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    textAlign: "center",
                    minHeight: 340 * scaleFactor,
                    boxShadow: `0 20px 60px ${primary}22`,
                  }}
                >
                  <div
                    style={{
                      width: 86 * scaleFactor,
                      height: 86 * scaleFactor,
                      borderRadius: 22 * scaleFactor,
                      background: `linear-gradient(135deg, ${primary}, ${theme.secondary})`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 38 * scaleFactor,
                      fontWeight: 800,
                      color: "#fff",
                      marginBottom: 22 * scaleFactor,
                    }}
                  >
                    {String(sceneIndex + 1).padStart(2, "0")}
                  </div>
                  <div style={{ fontSize: 22 * scaleFactor, color: theme.accent, fontWeight: 700, marginBottom: 10 * scaleFactor }}>
                    {scene.badge || "Key Focus"}
                  </div>
                  <div style={{ fontSize: 18 * scaleFactor, color: theme.muted, lineHeight: 1.5, ...clampStyle(4) }}>
                    {scene.subtitle || scene.title}
                  </div>
                </div>
              )
            )}
          </div>
        );
      }
    }
  };

  return (
    <div
      style={{
        width,
        height,
        position: "relative",
        background: bg,
        overflow: "hidden",
        fontFamily: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
        opacity: enterOpacity * exitOpacity,
      }}
    >
      {/* Subtle animated gradient orbs (no CSS blur filter for fast software rendering) */}
      <div
        style={{
          position: "absolute",
          top: -220 + driftY,
          left: -180 + driftX,
          width: 780 * scaleFactor,
          height: 780 * scaleFactor,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${primary}36 0%, ${primary}14 35%, transparent 68%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: -240 - driftY,
          right: -160 - driftX,
          width: 740 * scaleFactor,
          height: 740 * scaleFactor,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${theme.secondary}30 0%, ${theme.secondary}12 35%, transparent 68%)`,
        }}
      />
      {/* Subtle architectural grid */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `linear-gradient(${theme.gridColor} 1px, transparent 1px), linear-gradient(90deg, ${theme.gridColor} 1px, transparent 1px)`,
          backgroundSize: `${64 * scaleFactor}px ${64 * scaleFactor}px`,
          pointerEvents: "none",
        }}
      />

      {/* Top brand bar */}
      <div
        style={{
          position: "absolute",
          top: 32 * scaleFactor,
          left: padX,
          right: padX,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          zIndex: 5,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 * scaleFactor }}>
          <div
            style={{
              width: 12 * scaleFactor,
              height: 12 * scaleFactor,
              borderRadius: 4 * scaleFactor,
              background: `linear-gradient(135deg, ${primary}, ${theme.secondary})`,
            }}
          />
          <span style={{ fontSize: 16 * scaleFactor, fontWeight: 700, color: theme.muted, letterSpacing: 1.5, textTransform: "uppercase" }}>
            {scene.logoText || "GenScene"}
          </span>
        </div>
        <span style={{ fontSize: 15 * scaleFactor, color: theme.muted, fontWeight: 600 }}>
          {String(sceneIndex + 1).padStart(2, "0")} / {String(totalScenes).padStart(2, "0")}
        </span>
      </div>

      {/* Main slide content */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          width: "100%",
          height: "100%",
          padding: `${padTop}px ${padX}px ${padBottom}px ${padX}px`,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          overflow: "hidden",
          transform: containerTransform,
        }}
      >
        {renderContent()}
      </div>

      {/* Lower third */}
      {hasLowerThird && (
        <div
          style={{
            position: "absolute",
            left: padX,
            bottom: (isPortrait ? 190 : 122) * scaleFactor,
            maxWidth: "70%",
            padding: `${8 * scaleFactor}px ${18 * scaleFactor}px`,
            borderLeft: `4px solid ${primary}`,
            background: "rgba(9,11,22,0.78)",
            borderRadius: 6 * scaleFactor,
            fontSize: 15 * scaleFactor,
            color: "#F7F7FC",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            zIndex: 6,
          }}
        >
          {scene.lowerThird}
        </div>
      )}

      {/* Optional illustrative disclaimer */}
      {disclaimer && (
        <div
          style={{
            position: "absolute",
            right: padX,
            top: 34 * scaleFactor,
            padding: `${4 * scaleFactor}px ${10 * scaleFactor}px`,
            borderRadius: 6 * scaleFactor,
            background: "rgba(245,158,11,0.16)",
            border: "1px solid rgba(245,158,11,0.4)",
            fontSize: 11 * scaleFactor,
            color: "#FDE68A",
            display: "none",
          }}
        >
          {disclaimer}
        </div>
      )}

      {/* Bottom progress bar */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 5 * scaleFactor,
          background: "rgba(255,255,255,0.08)",
          zIndex: 10,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${((sceneIndex + frame / Math.max(durationInFrames, 1)) / Math.max(totalScenes, 1)) * 100}%`,
            background: `linear-gradient(90deg, ${primary}, ${theme.secondary}, ${theme.accent})`,
          }}
        />
      </div>
    </div>
  );
};

const SlideHeader: React.FC<{
  scene: RemotionSceneData;
  theme: SlideTheme;
  primary: string;
  textCol: string;
  titleSize: number;
  subtitleSize: number;
  scaleFactor: number;
  titleMaxLines?: number;
}> = ({ scene, theme, primary, textCol, titleSize, subtitleSize, scaleFactor, titleMaxLines = 3 }) => (
  <div style={{ minWidth: 0 }}>
    {scene.badge && (
      <div
        style={{
          display: "inline-block",
          padding: `${6 * scaleFactor}px ${16 * scaleFactor}px`,
          borderRadius: 999,
          background: `${primary}25`,
          border: `1px solid ${primary}66`,
          color: theme.accent,
          fontSize: 14 * scaleFactor,
          fontWeight: 700,
          letterSpacing: 1.8,
          textTransform: "uppercase",
          marginBottom: 14 * scaleFactor,
        }}
      >
        {scene.badge}
      </div>
    )}
    <h2 style={{ fontSize: titleSize, fontWeight: 800, color: textCol, margin: 0, lineHeight: 1.15, wordBreak: "break-word", ...clampStyle(titleMaxLines) }}>
      {scene.title}
    </h2>
    {scene.subtitle && (
      <p style={{ fontSize: subtitleSize, color: theme.muted, margin: `${10 * scaleFactor}px 0 0 0`, lineHeight: 1.38, ...clampStyle(2) }}>
        {scene.subtitle}
      </p>
    )}
  </div>
);
