import { Composition, staticFile } from "remotion";
import { MusicSheetDemo } from "./Composition";
import { loadMusicXml } from "./musicxml/loadMusicXml";
import {
  FRAMES_PER_SECOND,
  getTimelineDurationInFrames,
  parseMusicTimeline,
} from "./musicxml/timeline";

const DEFAULT_DURATION_IN_FRAMES = 4311;
const calculateScoreDuration = async () => {
  const xml = await loadMusicXml(staticFile("samples/rieding.musicxml"));
  return {
    durationInFrames: getTimelineDurationInFrames(parseMusicTimeline(xml)),
  };
};

export const RemotionRoot = () => (
  <Composition
    id="MusicSheetDemo"
    component={MusicSheetDemo}
    durationInFrames={DEFAULT_DURATION_IN_FRAMES}
    calculateMetadata={calculateScoreDuration}
    fps={FRAMES_PER_SECOND}
    width={1920}
    height={1080}
  />
);
