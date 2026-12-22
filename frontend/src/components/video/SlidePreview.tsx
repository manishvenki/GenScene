import React from "react";
import { apiUrl } from "../../lib/api";
import { SLIDE_THEMES } from "../../lib/utils";
import { Scene } from "../../types";

interface SlidePreviewProps {
  scene: Scene | null;
  themeId?: string;
  aspectRatio?: "16:9" | "9:16" | "1:1";
  subtitlePreview?: string;
}

export const SlidePreview: React.FC<SlidePreviewProps> = ({
  scene,
  themeId = "midnight-purple",
  aspectRatio = "16:9",
  subtitlePreview,
}) => {
  const theme = SLIDE_THEMES.find((t) => t.id === themeId) || SLIDE_THEMES[0];
  const primary = scene?.accentColor || theme.primary;
  const bg = scene?.backgroundColor || theme.bg;
  const textCol = scene?.textColor || theme.text;

  const ratioClass =
    aspectRatio === "9:16"
      ? "aspect-[9/16] max-h-[520px] mx-auto"
      : aspectRatio === "1:1"
      ? "aspect-square max-h-[460px] mx-auto"
      : "aspect-video w-full";

  if (!scene) {
    return (
      <div className={`${ratioClass} rounded-2xl bg-[#0D1020] border border-white/10 flex items-center justify-center text-[#969CB3] text-sm`}>
        Select a scene to preview
      </div>
    );
  }

  return (
    <div
      className={`${ratioClass} rounded-2xl relative overflow-hidden border border-white/15 shadow-2xl flex flex-col justify-between p-6 md:p-8`}
      style={{ background: bg, color: textCol }}
    >
      {/* Ambient glows */}
      <div
        className="absolute -top-16 -left-16 w-64 h-64 rounded-full blur-3xl opacity-35 pointer-events-none"
        style={{ background: primary }}
      />
      <div
        className="absolute -bottom-20 -right-16 w-64 h-64 rounded-full blur-3xl opacity-25 pointer-events-none"
        style={{ background: theme.secondary }}
      />

      {/* Header bar */}
      <div className="relative z-10 flex items-center justify-between text-[11px] uppercase tracking-widest opacity-70 font-semibold">
        <span>{scene.logoText || "GenScene"}</span>
        <span>Scene {String(scene.order).padStart(2, "0")}</span>
      </div>

      {/* Main Content */}
      <div className="relative z-10 my-auto py-4">
        {scene.badge && (
          <div
            className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider mb-3 border"
            style={{ background: `${primary}28`, borderColor: `${primary}66`, color: theme.accent }}
          >
            {scene.badge}
          </div>
        )}
        <h2
          className={`font-extrabold leading-tight ${
            scene.layout === "cover" || scene.layout === "closing"
              ? "text-2xl md:text-3xl text-center"
              : "text-xl md:text-2xl"
          }`}
        >
          {scene.title}
        </h2>
        {scene.subtitle && (
          <p
            className={`text-xs md:text-sm opacity-75 mt-2 ${
              scene.layout === "cover" || scene.layout === "closing" ? "text-center" : ""
            }`}
          >
            {scene.subtitle}
          </p>
        )}

        {scene.layout === "product-showcase" ? (
          <div className="mt-3 grid grid-cols-12 gap-4 items-center">
            <div className="col-span-5 bg-white rounded-xl p-2 flex items-center justify-center aspect-square overflow-hidden">
              {scene.imageUrl ? (
                <img
                  src={apiUrl(scene.imageUrl)}
                  alt={scene.title}
                  className="max-w-full max-h-full object-contain rounded-lg"
                />
              ) : (
                <span className="text-[10px] text-slate-500 text-center">{scene.title}</span>
              )}
            </div>
            <div className="col-span-7 space-y-2">
              {scene.productMeta?.currentPrice !== undefined && scene.productMeta?.currentPrice !== null && (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-xl font-extrabold" style={{ color: theme.accent }}>
                    {scene.productMeta.currency === "INR" ? "₹" : scene.productMeta.currency === "USD" ? "$" : ""}
                    {Number(scene.productMeta.currentPrice).toLocaleString("en-IN")}
                  </span>
                  {scene.productMeta.originalPrice && scene.productMeta.originalPrice > Number(scene.productMeta.currentPrice) && (
                    <span className="text-xs line-through opacity-60">
                      {scene.productMeta.currency === "INR" ? "₹" : scene.productMeta.currency === "USD" ? "$" : ""}
                      {Number(scene.productMeta.originalPrice).toLocaleString("en-IN")}
                    </span>
                  )}
                  {scene.productMeta.discountText && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                      {scene.productMeta.discountText}
                    </span>
                  )}
                </div>
              )}
              {scene.bullets?.slice(0, 3).map((b, i) => (
                <div key={i} className="text-xs opacity-90 flex items-start gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ background: primary }} />
                  <span>{b}</span>
                </div>
              ))}
            </div>
          </div>
        ) : scene.layout === "warning" ? (
          <div className="mt-4 p-4 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs md:text-sm font-medium">
            ⚠ {scene.warningText || scene.bullets?.[0] || scene.narration}
          </div>
        ) : scene.layout === "process-flow" && (scene.processSteps?.length || 0) > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-4">
            {scene.processSteps!.slice(0, 6).map((st, i) => (
              <div key={i} className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[10px] font-bold" style={{ color: theme.accent }}>
                  STEP {st.step || i + 1}
                </div>
                <div className="text-xs font-semibold truncate">{st.title}</div>
              </div>
            ))}
          </div>
        ) : (
          scene.bullets?.length > 0 && (
            <ul
              className={`mt-4 space-y-1.5 text-xs md:text-sm ${
                scene.layout === "cover" || scene.layout === "closing"
                  ? "flex flex-wrap gap-2 justify-center space-y-0"
                  : ""
              }`}
            >
              {scene.bullets.slice(0, 5).map((b, i) => (
                <li
                  key={i}
                  className={
                    scene.layout === "cover" || scene.layout === "closing"
                      ? "px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 text-xs"
                      : "flex items-start gap-2"
                  }
                >
                  {scene.layout !== "cover" && scene.layout !== "closing" && (
                    <span
                      className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                      style={{ background: primary }}
                    />
                  )}
                  <span className="opacity-90">{b}</span>
                </li>
              ))}
            </ul>
          )
        )}
      </div>

      {/* Subtitle overlay preview */}
      <div className="relative z-10 flex justify-center">
        {(subtitlePreview || scene.narration) && (
          <div className="px-3 py-1.5 rounded-lg bg-black/70 border border-white/10 text-[11px] md:text-xs text-center max-w-[90%] truncate">
            {subtitlePreview || scene.narration.slice(0, 88)}
          </div>
        )}
      </div>
    </div>
  );
};
