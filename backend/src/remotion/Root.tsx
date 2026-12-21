import React from "react";
import { Composition } from "remotion";
import { GenSceneVideo, GenSceneVideoProps } from "./GenSceneVideo";

const defaultProps: GenSceneVideoProps = {
  projectTitle: "GenScene Preview",
  themeId: "midnight-purple",
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 180,
  scenes: [
    {
      id: "demo-1",
      order: 1,
      title: "GenScene",
      subtitle: "From information to imagination.",
      layout: "cover",
      bullets: ["AI Scripting", "Remotion Slides", "Synchronized Subtitles"],
      narration: "Welcome to GenScene. From information to imagination.",
      badge: "AI Video Platform",
      durationSec: 6,
      startSec: 0,
    },
  ],
  cues: [],
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="GenSceneVideo"
      component={GenSceneVideo as unknown as React.FC<Record<string, unknown>>}
      durationInFrames={defaultProps.durationInFrames}
      fps={defaultProps.fps}
      width={defaultProps.width}
      height={defaultProps.height}
      defaultProps={defaultProps as unknown as Record<string, unknown>}
      calculateMetadata={({ props }) => {
        const p = props as unknown as GenSceneVideoProps;
        return {
          durationInFrames: Math.max(30, p.durationInFrames || 180),
          width: p.width || 1920,
          height: p.height || 1080,
          fps: p.fps || 30,
        };
      }}
    />
  );
};
