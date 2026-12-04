import { Composition } from "remotion";
import { MusicSheetDemo } from "./Composition";
import {
  FRAMES_PER_SECOND,
  getTimelineDurationInFrames,
} from "./musicxml/timeline";

const SCORE_HANDOFF_ENDPOINT = "http://127.0.0.1:4312/current-score";
const AUDIO_STATUS_ENDPOINT = "http://127.0.0.1:4312/generated-audio/status";

const calculateScoreMetadata = async ({ props }) => {
  let savedProject = props.scoreData
    ? {
        ...props.scoreData,
        canvas: props.canvas,
        scoreScale: props.scoreScale,
        backgroundColor: props.backgroundColor,
        textLayers: props.textLayers,
      }
    : null;
  if (!savedProject) {
    const response = await fetch(SCORE_HANDOFF_ENDPOINT, { cache: "no-store" });
    if (response.status === 404)
      return { props: { ...props, scoreData: null } };
    if (!response.ok) throw new Error("Could not load the uploaded score.");
    savedProject = await response.json();
  }
  const { canvas, scoreScale, backgroundColor, textLayers, ...scoreData } =
    savedProject;
  const audioStatusResponse = props.exportAudioSource
    ? null
    : await fetch(AUDIO_STATUS_ENDPOINT, { cache: "no-store" });
  const audioStatus = audioStatusResponse?.ok
    ? await audioStatusResponse.json()
    : { available: false };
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
      exportAudioSource:
        props.exportAudioSource ||
        (audioStatus.available
          ? "http://127.0.0.1:4312/generated-audio"
          : null),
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
      exportAudioSource: null,
    }}
    calculateMetadata={calculateScoreMetadata}
  />
);
