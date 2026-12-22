import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { apiUrl } from "../../lib/api";
import { SLIDE_THEMES } from "../../lib/utils";
import { Scene } from "../../types";

interface SlidePreviewProps {
  scene: Scene | null;
  themeId?: string;
  aspectRatio?: "16:9" | "9:16" | "1:1";
  subtitlePreview?: string;
  sceneIndex?: number;
  totalScenes?: number;
}

const THEME_EXTRAS: Record<string, { surface: string; surfaceBorder: string; muted: string; gridColor: string }> = {
  "midnight-purple": {
    surface: "rgba(20, 24, 42, 0.82)",
    surfaceBorder: "rgba(128, 87, 245, 0.32)",
    muted: "#969CB3",
    gridColor: "rgba(128, 87, 245, 0.08)",
  },
  "electric-blue": {
    surface: "rgba(15, 25, 52, 0.84)",
    surfaceBorder: "rgba(58, 141, 255, 0.32)",
    muted: "#8FA3C8",
    gridColor: "rgba(58, 141, 255, 0.08)",
  },
  "corporate-slate": {
    surface: "rgba(22, 27, 38, 0.88)",
    surfaceBorder: "rgba(148, 163, 184, 0.25)",
    muted: "#94A3B8",
    gridColor: "rgba(148, 163, 184, 0.06)",
  },
  "emerald-tech": {
    surface: "rgba(11, 31, 34, 0.84)",
    surfaceBorder: "rgba(16, 185, 129, 0.3)",
    muted: "#89B0AC",
    gridColor: "rgba(16, 185, 129, 0.07)",
  },
  "clean-light": {
    surface: "rgba(255, 255, 255, 0.94)",
    surfaceBorder: "rgba(99, 102, 241, 0.2)",
    muted: "#475569",
    gridColor: "rgba(99, 102, 241, 0.06)",
  },
};

function calcAdaptiveTitleSize(text: string, base: number, min: number): number {
  const len = (text || "").trim().length;
  if (len > 82) return Math.max(min, Math.round(base * 0.72));
  if (len > 62) return Math.max(min, Math.round(base * 0.8));
  if (len > 44) return Math.max(min, Math.round(base * 0.88));
  return base;
}

const clampStyle = (lines: number): React.CSSProperties => ({
  display: "-webkit-box",
  WebkitLineClamp: lines,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
});

/**
 * Renders the slide on a true Remotion-matched logical canvas (1920x1080, 1080x1920, or 1080x1080)
 * scaled smoothly via ResizeObserver so preview matches exported MP4 frames 1:1 with zero clipping.
 */
export const SlidePreview: React.FC<SlidePreviewProps> = ({
  scene,
  themeId = "midnight-purple",
  aspectRatio = "16:9",
  subtitlePreview,
  sceneIndex,
  totalScenes,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number>(0);
  const [imgFailed, setImgFailed] = useState(false);

  const dims = useMemo(() => {
    if (aspectRatio === "9:16") return { width: 1080, height: 1920 };
    if (aspectRatio === "1:1") return { width: 1080, height: 1080 };
    return { width: 1920, height: 1080 };
  }, [aspectRatio]);

  useEffect(() => {
    setImgFailed(false);
  }, [scene?._id, scene?.imageUrl]);

  const hasScene = Boolean(scene);

  useLayoutEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        setScale(Math.min(w / dims.width, h / dims.height));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [dims.width, dims.height, hasScene]);

  const ratioClass =
    aspectRatio === "9:16"
      ? "aspect-[9/16] max-h-[500px] h-full mx-auto w-auto"
      : aspectRatio === "1:1"
      ? "aspect-square max-h-[460px] h-full mx-auto w-auto"
      : "aspect-video w-full";

  if (!scene) {
    return (
      <div className={`${ratioClass} rounded-2xl bg-[#0D1020] border border-white/10 flex items-center justify-center text-[#969CB3] text-sm`}>
        Select a scene to preview
      </div>
    );
  }

  const theme = SLIDE_THEMES.find((t) => t.id === themeId) || SLIDE_THEMES[0];
  const extras = THEME_EXTRAS[theme.id] || THEME_EXTRAS["midnight-purple"];
  const primary = scene.accentColor || theme.primary;
  const bg = scene.backgroundColor || theme.bg;
  const textCol = scene.textColor || theme.text;

  const isPortrait = dims.height > dims.width;
  const isSquare = dims.height === dims.width;
  const isHero = scene.layout === "cover" || scene.layout === "closing";

  const hasLowerThird = Boolean(scene.lowerThird && scene.lowerThird.trim());
  const padX = isPortrait ? 64 : isSquare ? 68 : 104;
  const padTop = isPortrait ? 108 : isSquare ? 82 : 88;
  const padBottom = isPortrait ? (hasLowerThird ? 260 : 220) : isSquare ? (hasLowerThird ? 186 : 152) : hasLowerThird ? 184 : 150;

  const baseTitleSize = isHero ? (isSquare ? 56 : 66) : isSquare ? 40 : 48;
  const titleSize = calcAdaptiveTitleSize(scene.title, baseTitleSize, isHero ? 38 : 30);
  const subtitleSize = isHero ? (isSquare ? 24 : 27) : isSquare ? 19 : 22;
  const bodySize = isSquare ? 19 : 22;

  const hasImage = Boolean(scene.imageUrl) && !imgFailed;
  const imageSrc = scene.imageUrl ? apiUrl(scene.imageUrl) : "";

  const displayIdx = sceneIndex !== undefined ? sceneIndex + 1 : scene.order || 1;
  const displayTotal = totalScenes && totalScenes > 0 ? totalScenes : undefined;

  const renderHeader = (overrideTitleSize?: number, overrideClamp = 3) => (
    <div style={{ minWidth: 0 }}>
      {scene.badge && (
        <div
          style={{
            display: "inline-block",
            padding: "6px 16px",
            borderRadius: 999,
            background: `${primary}25`,
            border: `1px solid ${primary}66`,
            color: theme.accent,
            fontSize: 15,
            fontWeight: 700,
            letterSpacing: 1.8,
            textTransform: "uppercase",
            marginBottom: 14,
          }}
        >
          {scene.badge}
        </div>
      )}
      <h2
        style={{
          fontSize: overrideTitleSize ?? titleSize,
          fontWeight: 800,
          color: textCol,
          margin: 0,
          lineHeight: 1.15,
          wordBreak: "break-word",
          ...clampStyle(overrideClamp),
        }}
      >
        {scene.title}
      </h2>
      {scene.subtitle && (
        <p
          style={{
            fontSize: subtitleSize,
            color: extras.muted,
            margin: "10px 0 0 0",
            lineHeight: 1.38,
            ...clampStyle(2),
          }}
        >
          {scene.subtitle}
        </p>
      )}
    </div>
  );

  const renderBody = () => {
    switch (scene.layout) {
      case "product-showcase": {
        const pm = scene.productMeta || {};
        const currencySym =
          pm.currency === "INR"
            ? "₹"
            : pm.currency === "USD"
            ? "$"
            : pm.currency === "EUR"
            ? "€"
            : pm.currency === "GBP"
            ? "£"
            : pm.currency
            ? `${pm.currency} `
            : "";
        const hasPrice = pm.currentPrice !== undefined && pm.currentPrice !== null;
        const pTitleSize = calcAdaptiveTitleSize(scene.title, isSquare ? 36 : isPortrait ? 44 : 44, isSquare ? 26 : 30);
        const stacked = isPortrait || isSquare;

        return (
          <div
            style={{
              display: "flex",
              flexDirection: stacked ? "column" : "row",
              gap: stacked ? (isSquare ? 28 : 40) : 52,
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              height: "100%",
              minHeight: 0,
              minWidth: 0,
              overflow: "hidden",
            }}
          >
            {/* Image Card strictly bounded to frame */}
            <div
              style={{
                flex: stacked ? `0 0 ${isPortrait ? "48%" : "47%"}` : "0 0 46%",
                width: stacked ? "100%" : undefined,
                height: stacked ? undefined : "100%",
                maxHeight: stacked ? (isPortrait ? "48%" : "47%") : "100%",
                minHeight: 0,
                minWidth: 0,
                background: "#FFFFFF",
                borderRadius: 24,
                padding: isSquare ? 20 : 28,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                boxShadow: "0 24px 64px rgba(0,0,0,0.42)",
                boxSizing: "border-box",
              }}
            >
              {hasImage ? (
                <img
                  src={imageSrc}
                  alt={scene.title}
                  onError={() => setImgFailed(true)}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    objectPosition: "center",
                    display: "block",
                    borderRadius: 12,
                  }}
                />
              ) : (
                <div style={{ color: "#475569", fontSize: 22, fontWeight: 600, textAlign: "center", padding: 16 }}>
                  {scene.title}
                </div>
              )}
            </div>

            {/* Product Details Column strictly bounded to frame */}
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
                gap: isSquare ? 14 : 20,
                overflow: "hidden",
              }}
            >
              {renderHeader(pTitleSize, isSquare ? 2 : 3)}

              {hasPrice && (
                <div style={{ display: "flex", alignItems: "baseline", gap: 16, flexWrap: "wrap" }}>
                  <span style={{ fontSize: isSquare ? 42 : 52, fontWeight: 800, color: theme.accent, lineHeight: 1.05 }}>
                    {currencySym}
                    {Number(pm.currentPrice).toLocaleString("en-IN")}
                  </span>
                  {pm.originalPrice && pm.originalPrice > Number(pm.currentPrice) && (
                    <span style={{ fontSize: isSquare ? 22 : 26, color: extras.muted, textDecoration: "line-through" }}>
                      {currencySym}
                      {Number(pm.originalPrice).toLocaleString("en-IN")}
                    </span>
                  )}
                  {pm.discountText && (
                    <span
                      style={{
                        padding: "6px 14px",
                        borderRadius: 999,
                        background: "rgba(16,185,129,0.18)",
                        border: "1px solid rgba(16,185,129,0.5)",
                        color: "#34D399",
                        fontSize: isSquare ? 15 : 18,
                        fontWeight: 700,
                      }}
                    >
                      {pm.discountText}
                    </span>
                  )}
                </div>
              )}

              {pm.availability && (
                <div style={{ fontSize: isSquare ? 16 : 18, color: pm.availability === "InStock" ? "#34D399" : "#FBBF24", fontWeight: 600 }}>
                  ● {pm.availability === "InStock" ? "In Stock" : pm.availability}
                  {pm.sku ? `  ·  SKU: ${pm.sku}` : ""}
                </div>
              )}

              {scene.bullets?.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: isSquare ? 8 : 12, minHeight: 0, overflow: "hidden" }}>
                  {scene.bullets.slice(0, isSquare ? 3 : 4).map((b, idx) => (
                    <div key={idx} style={{ display: "flex", alignItems: "flex-start", gap: 12, minWidth: 0 }}>
                      <div style={{ width: 9, height: 9, borderRadius: 999, marginTop: 10, background: primary, flexShrink: 0 }} />
                      <span style={{ fontSize: isSquare ? 18 : 21, color: textCol, lineHeight: 1.38, ...clampStyle(2) }}>{b}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      }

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
            {hasImage && (
              <div
                style={{
                  width: isPortrait ? 340 : 280,
                  height: isPortrait ? 240 : 180,
                  borderRadius: 20,
                  overflow: "hidden",
                  background: "rgba(255,255,255,0.06)",
                  border: `1px solid ${extras.surfaceBorder}`,
                  padding: 12,
                  marginBottom: 24,
                  flexShrink: 0,
                }}
              >
                <img
                  src={imageSrc}
                  alt={scene.title}
                  onError={() => setImgFailed(true)}
                  style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", borderRadius: 12 }}
                />
              </div>
            )}
            {scene.badge && (
              <div
                style={{
                  padding: "8px 22px",
                  borderRadius: 999,
                  background: `linear-gradient(90deg, ${primary}33, ${theme.secondary}33)`,
                  border: `1px solid ${primary}77`,
                  color: theme.accent,
                  fontSize: 16,
                  fontWeight: 600,
                  letterSpacing: 2.2,
                  textTransform: "uppercase",
                  marginBottom: 26,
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
                ...clampStyle(3),
              }}
            >
              {scene.title}
            </h1>
            <div
              style={{
                width: 120,
                height: 5,
                borderRadius: 4,
                background: `linear-gradient(90deg, ${primary}, ${theme.secondary}, ${theme.accent})`,
                margin: "26px 0",
                flexShrink: 0,
              }}
            />
            {scene.subtitle && (
              <p style={{ fontSize: subtitleSize, color: extras.muted, lineHeight: 1.45, maxWidth: "78%", margin: 0, ...clampStyle(2) }}>
                {scene.subtitle}
              </p>
            )}
            {scene.bullets?.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 14, justifyContent: "center", marginTop: 30 }}>
                {scene.bullets.slice(0, 4).map((b, i) => (
                  <div
                    key={i}
                    style={{
                      padding: "10px 20px",
                      borderRadius: 12,
                      background: extras.surface,
                      border: `1px solid ${extras.surfaceBorder}`,
                      color: textCol,
                      fontSize: 18,
                      fontWeight: 500,
                    }}
                  >
                    {b}
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case "warning":
        return (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", minHeight: 0, gap: 28, overflow: "hidden" }}>
            {renderHeader()}
            <div
              style={{
                background: "rgba(245, 158, 11, 0.12)",
                border: "2px solid rgba(245, 158, 11, 0.65)",
                borderRadius: 20,
                padding: "30px 36px",
              }}
            >
              <div style={{ fontSize: 22, fontWeight: 800, color: "#FBBF24", marginBottom: 14, letterSpacing: 1.5 }}>
                ⚠ CRITICAL REQUIREMENT
              </div>
              <div style={{ fontSize: isSquare ? 24 : 28, color: textCol, lineHeight: 1.45, fontWeight: 600, ...clampStyle(5) }}>
                {scene.warningText || scene.bullets?.[0] || scene.narration}
              </div>
            </div>
          </div>
        );

      case "process-flow": {
        const steps =
          scene.processSteps && scene.processSteps.length > 0
            ? scene.processSteps
            : (scene.bullets || []).map((b, idx) => {
                const [t, ...rest] = b.split(":");
                return { step: idx + 1, title: t.trim(), detail: rest.join(":").trim() };
              });
        return (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", minHeight: 0, gap: 28, overflow: "hidden" }}>
            {renderHeader()}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isPortrait ? "1fr" : `repeat(${isSquare ? 2 : Math.min(Math.max(steps.length, 2), 3)}, minmax(0, 1fr))`,
                gap: isSquare ? 16 : 22,
                minHeight: 0,
                overflow: "hidden",
              }}
            >
              {steps.slice(0, 6).map((st, idx) => (
                <div
                  key={idx}
                  style={{
                    background: extras.surface,
                    border: `1px solid ${extras.surfaceBorder}`,
                    borderRadius: 18,
                    padding: isSquare ? "18px 20px" : "22px 24px",
                    minWidth: 0,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      background: `linear-gradient(135deg, ${primary}, ${theme.secondary})`,
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 800,
                      fontSize: 19,
                      marginBottom: 12,
                    }}
                  >
                    {String(st.step || idx + 1).padStart(2, "0")}
                  </div>
                  <div style={{ fontSize: isSquare ? 19 : 21, fontWeight: 700, color: textCol, marginBottom: 6, ...clampStyle(2) }}>
                    {st.title}
                  </div>
                  {st.detail && (
                    <div style={{ fontSize: isSquare ? 15 : 17, color: extras.muted, lineHeight: 1.38, ...clampStyle(3) }}>{st.detail}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      }

      case "cards":
      case "agenda": {
        const items = (scene.bullets || []).slice(0, 6);
        return (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", minHeight: 0, gap: 28, overflow: "hidden" }}>
            {renderHeader()}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isPortrait ? "1fr" : "repeat(2, minmax(0, 1fr))",
                gap: isSquare ? 14 : 20,
                minHeight: 0,
                overflow: "hidden",
              }}
            >
              {items.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 16,
                    background: extras.surface,
                    border: `1px solid ${extras.surfaceBorder}`,
                    borderRadius: 16,
                    padding: isSquare ? "16px 18px" : "20px 22px",
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      minWidth: 36,
                      height: 36,
                      borderRadius: 10,
                      background: `${primary}28`,
                      border: `1px solid ${primary}66`,
                      color: theme.accent,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 700,
                      fontSize: 17,
                      flexShrink: 0,
                    }}
                  >
                    {idx + 1}
                  </div>
                  <div style={{ fontSize: items.length > 4 ? 19 : bodySize, color: textCol, lineHeight: 1.38, fontWeight: 500, ...clampStyle(3) }}>
                    {item}
                  </div>
                </div>
              ))}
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
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", minHeight: 0, gap: 28, overflow: "hidden" }}>
            {renderHeader()}
            <div
              style={{
                background: extras.surface,
                border: `1px solid ${extras.surfaceBorder}`,
                borderRadius: 20,
                padding: isSquare ? "24px 28px" : "30px 34px",
                display: "flex",
                flexDirection: "column",
                gap: 18,
              }}
            >
              {chartItems.slice(0, 6).map((item, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", gap: 18 }}>
                  <div style={{ width: isSquare ? 160 : 220, fontSize: 19, color: textCol, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {item.label}
                  </div>
                  <div style={{ flex: 1, height: 26, background: "rgba(255,255,255,0.06)", borderRadius: 999, overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${(item.value / maxVal) * 100}%`,
                        height: "100%",
                        borderRadius: 999,
                        background: `linear-gradient(90deg, ${primary}, ${theme.secondary})`,
                      }}
                    />
                  </div>
                  <div style={{ width: 84, textAlign: "right", fontSize: 19, fontWeight: 700, color: theme.accent }}>
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      }

      case "checklist":
      case "sop-step": {
        const checks = scene.checklistItems?.length ? scene.checklistItems : scene.bullets || [];
        return (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", minHeight: 0, gap: 24, overflow: "hidden" }}>
            {renderHeader()}
            <div style={{ display: "flex", flexDirection: "column", gap: checks.length > 5 ? 11 : 15, minHeight: 0, overflow: "hidden" }}>
              {checks.slice(0, 7).map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    padding: checks.length > 5 ? "12px 20px" : "16px 22px",
                    borderRadius: 14,
                    background: extras.surface,
                    border: `1px solid ${extras.surfaceBorder}`,
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 999,
                      background: scene.layout === "checklist" ? "#10B98128" : `${primary}33`,
                      border: `2px solid ${scene.layout === "checklist" ? "#10B981" : primary}`,
                      color: scene.layout === "checklist" ? "#34D399" : theme.accent,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 800,
                      fontSize: 18,
                      flexShrink: 0,
                    }}
                  >
                    {scene.layout === "checklist" ? "✓" : idx + 1}
                  </div>
                  <span style={{ fontSize: checks.length > 5 ? 19 : bodySize, color: textCol, fontWeight: 500, ...clampStyle(2) }}>{item}</span>
                </div>
              ))}
            </div>
          </div>
        );
      }

      default: {
        // title-bullets / split / quote
        const showRightPanel = (!isPortrait && !isSquare && scene.layout === "split") || (hasImage && !isPortrait && !isSquare);
        const stackedImage = hasImage && (isPortrait || isSquare);
        return (
          <div
            style={{
              display: "flex",
              flexDirection: stackedImage ? "column" : "row",
              gap: 44,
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
                  borderRadius: 20,
                  background: "rgba(255,255,255,0.06)",
                  border: `1px solid ${extras.surfaceBorder}`,
                  padding: 16,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                <img
                  src={imageSrc}
                  alt={scene.title}
                  onError={() => setImgFailed(true)}
                  style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", borderRadius: 12 }}
                />
              </div>
            )}
            <div style={{ flex: "1 1 0%", minWidth: 0, minHeight: 0, maxHeight: "100%", display: "flex", flexDirection: "column", justifyContent: "center", gap: 24, overflow: "hidden" }}>
              {renderHeader()}
              <div style={{ display: "flex", flexDirection: "column", gap: 15, minHeight: 0, overflow: "hidden" }}>
                {(scene.bullets || []).slice(0, 6).map((b, idx) => (
                  <div key={idx} style={{ display: "flex", alignItems: "flex-start", gap: 15, minWidth: 0 }}>
                    <div
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: 999,
                        marginTop: 10,
                        background: `linear-gradient(135deg, ${primary}, ${theme.accent})`,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ fontSize: bodySize, color: textCol, lineHeight: 1.4, fontWeight: 500, ...clampStyle(2) }}>{b}</div>
                  </div>
                ))}
              </div>
            </div>
            {showRightPanel && (
              hasImage ? (
                <div
                  style={{
                    flex: "0 0 42%",
                    height: "100%",
                    maxHeight: "100%",
                    minHeight: 0,
                    minWidth: 0,
                    background: "#FFFFFF",
                    borderRadius: 24,
                    padding: 24,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    boxShadow: "0 20px 60px rgba(0,0,0,0.36)",
                    boxSizing: "border-box",
                  }}
                >
                  <img
                    src={imageSrc}
                    alt={scene.title}
                    onError={() => setImgFailed(true)}
                    style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", borderRadius: 12 }}
                  />
                </div>
              ) : (
                <div
                  style={{
                    flex: "0 0 40%",
                    background: extras.surface,
                    border: `1px solid ${extras.surfaceBorder}`,
                    borderRadius: 24,
                    padding: 36,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    textAlign: "center",
                    minHeight: 340,
                    boxShadow: `0 20px 60px ${primary}22`,
                  }}
                >
                  <div
                    style={{
                      width: 84,
                      height: 84,
                      borderRadius: 22,
                      background: `linear-gradient(135deg, ${primary}, ${theme.secondary})`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 36,
                      fontWeight: 800,
                      color: "#fff",
                      marginBottom: 20,
                    }}
                  >
                    {String(displayIdx).padStart(2, "0")}
                  </div>
                  <div style={{ fontSize: 22, color: theme.accent, fontWeight: 700, marginBottom: 10 }}>
                    {scene.badge || "Key Focus"}
                  </div>
                  <div style={{ fontSize: 18, color: extras.muted, lineHeight: 1.45, ...clampStyle(4) }}>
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

  const activeSubText = subtitlePreview || (scene.narration ? scene.narration.slice(0, 120) : "");

  return (
    <div
      ref={outerRef}
      className={`${ratioClass} rounded-2xl relative overflow-hidden border border-white/15 shadow-2xl select-none`}
      style={{ background: bg }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: dims.width,
          height: dims.height,
          transform: `scale(${scale || 0.01})`,
          transformOrigin: "top left",
          opacity: scale > 0 ? 1 : 0,
          background: bg,
          color: textCol,
          overflow: "hidden",
          fontFamily: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Ambient radial glows */}
        <div
          style={{
            position: "absolute",
            top: -220,
            left: -180,
            width: 780,
            height: 780,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${primary}36 0%, ${primary}14 35%, transparent 68%)`,
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -240,
            right: -160,
            width: 740,
            height: 740,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${theme.secondary}30 0%, ${theme.secondary}12 35%, transparent 68%)`,
            pointerEvents: "none",
          }}
        />
        {/* Subtle grid */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: `linear-gradient(${extras.gridColor} 1px, transparent 1px), linear-gradient(90deg, ${extras.gridColor} 1px, transparent 1px)`,
            backgroundSize: "64px 64px",
            pointerEvents: "none",
          }}
        />

        {/* Header bar */}
        <div
          style={{
            position: "absolute",
            top: 32,
            left: padX,
            right: padX,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            zIndex: 5,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: 4,
                background: `linear-gradient(135deg, ${primary}, ${theme.secondary})`,
              }}
            />
            <span style={{ fontSize: 16, fontWeight: 700, color: extras.muted, letterSpacing: 1.5, textTransform: "uppercase" }}>
              {scene.logoText || "GenScene"}
            </span>
          </div>
          <span style={{ fontSize: 15, color: extras.muted, fontWeight: 600 }}>
            {String(displayIdx).padStart(2, "0")}
            {displayTotal ? ` / ${String(displayTotal).padStart(2, "0")}` : ""}
          </span>
        </div>

        {/* Main frame-bounded content area */}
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
          }}
        >
          {renderBody()}
        </div>

        {/* Lower third */}
        {hasLowerThird && (
          <div
            style={{
              position: "absolute",
              left: padX,
              bottom: isPortrait ? 190 : 122,
              maxWidth: "70%",
              padding: "8px 18px",
              borderLeft: `4px solid ${primary}`,
              background: "rgba(9,11,22,0.78)",
              borderRadius: 6,
              fontSize: 15,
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

        {/* Subtitle safe-area bar */}
        {activeSubText && (
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 40,
              display: "flex",
              justifyContent: "center",
              padding: "0 64px",
              zIndex: 20,
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                background: "rgba(9, 11, 22, 0.88)",
                borderRadius: 12,
                padding: "10px 22px",
                maxWidth: "88%",
                textAlign: "center",
                border: "1px solid rgba(255,255,255,0.1)",
                fontSize: isPortrait ? 30 : 28,
                fontWeight: 600,
                lineHeight: 1.32,
                color: "#F7F7FC",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {activeSubText}
            </div>
          </div>
        )}

        {/* Progress bar */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: 5,
            background: "rgba(255,255,255,0.08)",
            zIndex: 10,
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${displayTotal ? (displayIdx / displayTotal) * 100 : 100}%`,
              background: `linear-gradient(90deg, ${primary}, ${theme.secondary}, ${theme.accent})`,
            }}
          />
        </div>
      </div>
    </div>
  );
};
