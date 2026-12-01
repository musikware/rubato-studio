import { Composition } from "remotion";
import { MusicSheetDemo } from "./Composition";
import {
  FRAMES_PER_SECOND,
  getTimelineDurationInFrames,
} from "./musicxml/timeline";

const SCORE_HANDOFF_ENDPOINT = "http://127.0.0.1:4312/current-score";

const calculateScoreMetadata = async ({ props }) => {
  const response = await fetch(SCORE_HANDOFF_ENDPOINT, { cache: "no-store" });
  if (response.status === 404) return { props: { ...props, scoreData: null } };
  if (!response.ok) throw new Error("Could not load the uploaded score.");
  const savedProject = await response.json();
  const {
    canvas,
    scoreScale,
    scorePlacement: _ignoredScorePlacement,
    backgroundColor,
    textLayers,
    ...scoreData
  } = savedProject;
  return {
    width: canvas?.width || 1920,
    height: canvas?.height || 1080,
    durationInFrames: getTimelineDurationInFrames(
      scoreData.timeline,
      FRAMES_PER_SECOND,
    ),
    props: {
      ...props,
      scoreData,
      scoreScale: scoreScale || 1.05,
      backgroundColor: backgroundColor || "#FAF8F2",
      textLayers: textLayers || [],
    },
  };
};

export const RemotionRoot = () => (
  <Composition
    id="MusicSheetDemo"
    component={MusicSheetDemo}
    durationInFrames={4311}
    fps={FRAMES_PER_SECOND}
    width={1920}
    height={1080}
    defaultProps={{
      scoreData: null,
      scoreScale: 1.05,
      backgroundColor: "#FAF8F2",
      textLayers: [],
    }}
    calculateMetadata={calculateScoreMetadata}
  />
);
