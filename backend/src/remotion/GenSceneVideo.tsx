import React from "react";
import { AbsoluteFill, Sequence, useVideoConfig } from "remotion";
import { getTheme } from "./themes";
import { RemotionSceneData, SlideScene, SubtitleCueData, SubtitleStyleData } from "./components/SlideScene";
import { SubtitleBar } from "./components/SubtitleBar";

export interface GenSceneVideoProps {
  projectTitle: string;
  themeId?: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  scenes: RemotionSceneData[];
  cues: SubtitleCueData[];
  subtitleStyle?: SubtitleStyleData;
  disclaimer?: string;
}

export const GenSceneVideo: React.FC<GenSceneVideoProps> = ({
  themeId,
  scenes,
  cues,
  subtitleStyle,
  disclaimer,
}) => {
  const { fps } = useVideoConfig();
  const theme = getTheme(themeId);

  let cursorFrame = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: theme.bg }}>
      {scenes.map((scene, idx) => {
        const frames = Math.max(fps * 2, Math.round(scene.durationSec * fps));
        const from = cursorFrame;
        cursorFrame += frames;
        return (
          <Sequence key={scene.id || idx} from={from} durationInFrames={frames}>
            <SlideScene
              scene={scene}
              theme={theme}
              sceneIndex={idx}
              totalScenes={scenes.length}
              disclaimer={disclaimer}
            />
          </Sequence>
        );
      })}
      <SubtitleBar cues={cues} style={subtitleStyle} />
    </AbsoluteFill>
  );
};
