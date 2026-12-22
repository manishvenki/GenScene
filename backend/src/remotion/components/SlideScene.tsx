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

  const padX = isPortrait ? 64 : isSquare ? 72 : 108;
  const padTop = isPortrait ? 110 : 76;
  const padBottom = isPortrait ? 220 : 148;

  const titleSize = Math.round((scene.layout === "cover" || scene.layout === "closing" ? 68 : 48) * scaleFactor);
  const subtitleSize = Math.round((scene.layout === "cover" ? 28 : 22) * scaleFactor);
  const bodySize = Math.round(23 * scaleFactor);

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
              padding: `0 ${Math.round(padX * 0.6)}px`,
            }}
          >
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
        return (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isPortrait ? "1fr" : "0.95fr 1.05fr",
              gap: 44 * scaleFactor,
              alignItems: "center",
              height: "100%",
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: 24 * scaleFactor,
                padding: 24 * scaleFactor,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: isPortrait ? 320 * scaleFactor : 460 * scaleFactor,
                maxHeight: 540 * scaleFactor,
                overflow: "hidden",
                boxShadow: `0 24px 64px rgba(0,0,0,0.42)`,
                transform: `scale(${interpolate(enterProgress, [0, 1], [0.94, 1])})`,
                opacity: enterProgress,
              }}
            >
              {scene.imageUrl ? (
                <Img
                  src={scene.imageUrl}
                  style={{
                    maxWidth: "100%",
                    maxHeight: isPortrait ? 280 * scaleFactor : 440 * scaleFactor,
                    objectFit: "contain",
                    borderRadius: 12 * scaleFactor,
                  }}
                />
              ) : (
                <div style={{ color: "#475569", fontSize: 22 * scaleFactor, fontWeight: 600 }}>
                  {scene.title}
                </div>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 20 * scaleFactor }}>
              <SlideHeader scene={scene} theme={theme} primary={primary} textCol={textCol} titleSize={Math.round(44 * scaleFactor)} subtitleSize={subtitleSize} scaleFactor={scaleFactor} />

              {hasPrice && (
                <div style={{ display: "flex", alignItems: "baseline", gap: 16 * scaleFactor, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 52 * scaleFactor, fontWeight: 800, color: theme.accent }}>
                    {currencySym}{Number(pm.currentPrice).toLocaleString("en-IN")}
                  </span>
                  {pm.originalPrice && pm.originalPrice > Number(pm.currentPrice) && (
                    <span style={{ fontSize: 26 * scaleFactor, color: theme.muted, textDecoration: "line-through" }}>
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
                        fontSize: 18 * scaleFactor,
                        fontWeight: 700,
                      }}
                    >
                      {pm.discountText}
                    </span>
                  )}
                </div>
              )}

              {pm.availability && (
                <div style={{ fontSize: 17 * scaleFactor, color: pm.availability === "InStock" ? "#34D399" : "#FBBF24", fontWeight: 600 }}>
                  ● {pm.availability === "InStock" ? "In Stock" : pm.availability}
                  {pm.sku ? `  ·  SKU: ${pm.sku}` : ""}
                </div>
              )}

              {scene.bullets?.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 * scaleFactor }}>
                  {scene.bullets.slice(0, 4).map((b, idx) => (
                    <div key={idx} style={{ display: "flex", alignItems: "flex-start", gap: 12 * scaleFactor }}>
                      <div style={{ width: 9 * scaleFactor, height: 9 * scaleFactor, borderRadius: 999, marginTop: 9 * scaleFactor, background: primary, flexShrink: 0 }} />
                      <span style={{ fontSize: 21 * scaleFactor, color: textCol, lineHeight: 1.4 }}>{b}</span>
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
        return (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isPortrait || scene.layout !== "split" ? "1fr" : "1.1fr 0.9fr",
              gap: 44 * scaleFactor,
              alignItems: "center",
              height: "100%",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 28 * scaleFactor }}>
              <SlideHeader scene={scene} theme={theme} primary={primary} textCol={textCol} titleSize={titleSize} subtitleSize={subtitleSize} scaleFactor={scaleFactor} />
              <div style={{ display: "flex", flexDirection: "column", gap: 18 * scaleFactor }}>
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
                      <div style={{ fontSize: bodySize, color: textCol, lineHeight: 1.45, fontWeight: 500 }}>{b}</div>
                    </div>
                  );
                })}
              </div>
            </div>
            {!isPortrait && scene.layout === "split" && (
              <div
                style={{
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
                <div style={{ fontSize: 18 * scaleFactor, color: theme.muted, lineHeight: 1.5 }}>
                  {scene.subtitle || scene.title}
                </div>
              </div>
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
          transform: containerTransform,
        }}
      >
        {renderContent()}
      </div>

      {/* Lower third */}
      {scene.lowerThird && (
        <div
          style={{
            position: "absolute",
            left: padX,
            bottom: 124 * scaleFactor,
            padding: `${8 * scaleFactor}px ${18 * scaleFactor}px`,
            borderLeft: `4px solid ${primary}`,
            background: "rgba(9,11,22,0.72)",
            borderRadius: 6 * scaleFactor,
            fontSize: 15 * scaleFactor,
            color: "#F7F7FC",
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
}> = ({ scene, theme, primary, textCol, titleSize, subtitleSize, scaleFactor }) => (
  <div>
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
    <h2 style={{ fontSize: titleSize, fontWeight: 800, color: textCol, margin: 0, lineHeight: 1.15 }}>
      {scene.title}
    </h2>
    {scene.subtitle && (
      <p style={{ fontSize: subtitleSize, color: theme.muted, margin: `${10 * scaleFactor}px 0 0 0`, lineHeight: 1.4 }}>
        {scene.subtitle}
      </p>
    )}
  </div>
);
