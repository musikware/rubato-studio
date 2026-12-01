import { useCallback, useEffect, useState } from "react";
import {
  Audio,
  useCurrentFrame,
  useRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import { locateMeasure } from "../musicxml/timeline";
import { PlaybackCursor } from "./PlaybackCursor";
import { generateBackingTrack } from "../audio/generateBackingTrack";

const AUDIO_SAVE_ENDPOINT = "http://localhost:4312/generated-audio";
const SCORE_CARD_CONTENT_WIDTH = 1704;
const SCORE_VIEWPORT_HEIGHT = 640;
const SCORE_FOCUS_RATIO = 0.28;
const PLAYBACK_CURSOR_HEIGHT = 90;

async function saveGeneratedWav(blob) {
  const response = await globalThis.fetch(AUDIO_SAVE_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "audio/wav" },
    body: blob,
  });
  if (!response.ok)
    throw new Error(
      "The WAV rendered, but the project audio file could not be saved.",
    );
}

export const MusicSheet = ({ scoreData, onAudioTools }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { isRendering } = useRemotionEnvironment();
  const score = scoreData;
  const [audioSource, setAudioSource] = useState(null);
  const [audioDownloadUrl, setAudioDownloadUrl] = useState(null);
  const [audioStatus, setAudioStatus] = useState("idle");
  const [audioError, setAudioError] = useState(null);
  useEffect(
    () => () => {
      if (audioDownloadUrl) URL.revokeObjectURL(audioDownloadUrl);
    },
    [audioDownloadUrl],
  );

  const generateAudio = useCallback(async () => {
    if (!score || audioStatus === "generating") return;
    setAudioStatus("generating");
    setAudioError(null);
    let wavIsAvailableForDownload = false;
    try {
      const blob = await generateBackingTrack(
        score.noteEvents,
        score.timeline.at(-1)?.end || 0,
      );
      setAudioDownloadUrl(URL.createObjectURL(blob));
      wavIsAvailableForDownload = true;
      await saveGeneratedWav(blob);
      setAudioSource(AUDIO_SAVE_ENDPOINT);
      setAudioStatus("ready");
    } catch (e) {
      setAudioError(
        `${e instanceof Error ? e.message : "Audio generation failed."}${wavIsAvailableForDownload ? " The WAV download is still available." : ""}`,
      );
      setAudioStatus("error");
    }
  }, [score, audioStatus]);

  useEffect(() => {
    onAudioTools?.({
      status: audioStatus,
      error: audioError,
      downloadUrl: audioDownloadUrl,
      generate: generateAudio,
    });
  }, [onAudioTools, audioStatus, audioError, audioDownloadUrl, generateAudio]);
  if (!score) {
    return (
      <div className="score-message">Upload a score to preview it here.</div>
    );
  }

  const { measure, progress } = locateMeasure(score.timeline, frame, fps);
  const layout = score.measures[measure?.index] || score.measures[0];
  if (!layout)
    return <div className="score-message">No measure layout was found.</div>;
  const pageSvg = score.pages[layout.page];
  const pageBounds = score.pageBounds[layout.page];
  const scale = SCORE_CARD_CONTENT_WIDTH / pageBounds.width;
  const viewportHeight = SCORE_VIEWPORT_HEIGHT;
  const targetStaffY = layout.staffY;
  const focusY = viewportHeight * SCORE_FOCUS_RATIO;
  const pageOffsetY = focusY - (targetStaffY + layout.staffHeight / 2) * scale;
  const svg = pageSvg.replace("<svg ", '<svg class="score-page-svg" ');
  const cursorX = Math.max(
    0,
    Math.min(
      SCORE_CARD_CONTENT_WIDTH,
      (layout.x + layout.width * progress) * scale,
    ),
  );
  const cssVariables = {
    "--page-offset-y": `${pageOffsetY}px`,
    "--page-height": `${pageBounds.height * scale}px`,
    "--cursor-x": `${cursorX}px`,
    "--cursor-y": `${focusY - PLAYBACK_CURSOR_HEIGHT / 2}px`,
  };
  return (
    <div className="music-sheet-stage">
      <div className="music-sheet-card" style={cssVariables}>
        <div className="score-viewport">
          <div
            className="score-page"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
        <PlaybackCursor />
        <div className="measure-counter">{`Measure ${measure.number} / ${score.timeline.length} · ${score.fileName}`}</div>
        {audioSource && <Audio src={audioSource} />}
      </div>
    </div>
  );
};
