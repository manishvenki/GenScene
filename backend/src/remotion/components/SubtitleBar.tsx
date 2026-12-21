import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { SubtitleCueData, SubtitleStyleData } from "./SlideScene";

interface SubtitleBarProps {
  cues: SubtitleCueData[];
  style?: SubtitleStyleData;
}

export const SubtitleBar: React.FC<SubtitleBarProps> = ({ cues, style }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const currentTime = frame / fps;

  if (!cues || cues.length === 0) return null;

  const activeCue = cues.find((c) => currentTime >= c.start - 0.08 && currentTime <= c.end + 0.18);
  if (!activeCue) return null;

  const scale = Math.min(width, height) / 1080;
  const fontSize = Math.round((style?.fontSize || 34) * scale);
  const safeMargin = Math.round((style?.safeMarginPx || 44) * scale);
  const position = style?.position || "bottom";
  const textColor = style?.textColor || "#F7F7FC";
  const highlightColor = style?.highlightColor || "#C56AFF";
  const backgroundColor = style?.backgroundColor || "rgba(9, 11, 22, 0.88)";
  const animateHighlight = (style?.animation || "word-highlight") === "word-highlight";

  const posStyle: React.CSSProperties =
    position === "top"
      ? { top: safeMargin }
      : position === "center"
      ? { top: "50%", transform: "translateY(-50%)" }
      : { bottom: safeMargin };

  const words = activeCue.words && activeCue.words.length > 0 ? activeCue.words : null;

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        paddingLeft: Math.round(64 * scale),
        paddingRight: Math.round(64 * scale),
        zIndex: 50,
        pointerEvents: "none",
        ...posStyle,
      }}
    >
      <div
        style={{
          background: backgroundColor,
          borderRadius: 12 * scale,
          padding: `${10 * scale}px ${22 * scale}px`,
          maxWidth: "88%",
          textAlign: "center",
          boxShadow: "0 8px 28px rgba(0,0,0,0.45)",
          border: "1px solid rgba(255,255,255,0.1)",
          fontFamily: `${style?.fontFamily || "Inter"}, 'Segoe UI', system-ui, sans-serif`,
          fontSize,
          fontWeight: 600,
          lineHeight: 1.35,
        }}
      >
        {words && animateHighlight ? (
          words.map((w, i) => {
            const isActive = currentTime >= w.start - 0.04 && currentTime <= w.end + 0.08;
            const isPast = currentTime > w.end + 0.08;
            return (
              <span
                key={i}
                style={{
                  color: isActive ? highlightColor : isPast ? textColor : `${textColor}CC`,
                  textShadow: isActive ? `0 0 18px ${highlightColor}88` : "0 2px 6px rgba(0,0,0,0.7)",
                  transition: "color 0.08s ease",
                  marginRight: i < words.length - 1 ? "0.28em" : 0,
                  display: "inline-block",
                }}
              >
                {w.word}
              </span>
            );
          })
        ) : (
          <span style={{ color: textColor, textShadow: "0 2px 6px rgba(0,0,0,0.7)" }}>{activeCue.text}</span>
        )}
      </div>
    </div>
  );
};
