import { useCallback, useEffect, useState } from "react";
import { Audio, useCurrentFrame, useVideoConfig } from "remotion";
import { locateMeasure } from "../musicxml/timeline";
import { PlaybackCursor } from "./PlaybackCursor";
import { generateBackingTrack } from "../audio/generateBackingTrack";

const AUDIO_SAVE_ENDPOINT = "http://localhost:4312/generated-audio";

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

export const MusicSheet = ({ scoreData, onAudioTools, scoreScale = 1.05 }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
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
  const currentLayout = score.measures[measure?.index] || score.measures[0];
  if (!currentLayout)
    return <div className="score-message">No measure layout was found.</div>;
  const pageSystems = [
    ...new Map(
      score.measures
        .filter((item) => item.page === 0)
        .sort((a, b) => a.systemY - b.systemY)
        .map((item) => [item.systemY, item]),
    ).values(),
  ];
  const pageBounds = score.pageBounds[0];
  const viewportWidth = width * 0.97;
  const viewportHeight = height * 0.97;
  const scale = (viewportWidth / pageBounds.width) * scoreScale;
  const pageOffsetX = (viewportWidth - pageBounds.width * scale) / 2;
  const topInset = height * 0.015;
  const maxVisibleContentHeight = (viewportHeight - topInset * 2) / scale;
  let visibleSystems = pageSystems.slice(0, 4);
  while (
    visibleSystems.length > 1 &&
    visibleSystems.at(-1).systemY +
      visibleSystems.at(-1).systemHeight -
      pageBounds.y >
      maxVisibleContentHeight
  ) {
    visibleSystems = visibleSystems.slice(0, -1);
  }
  const lastVisibleSystem = visibleSystems.at(-1);
  const visiblePageEnd = lastVisibleSystem
    ? lastVisibleSystem.systemY + lastVisibleSystem.systemHeight
    : pageBounds.y + pageBounds.height;
  const visibleContentHeight = visiblePageEnd - pageBounds.y;
  const pageWindowHeight = visibleContentHeight * scale;
  const visibleSheetHeight = Math.min(
    viewportHeight,
    pageWindowHeight + topInset * 2,
  );
  const pageOffsetY = topInset;
  const cursorHeight = currentLayout.staffHeight * scale;
  const cursorY =
    pageOffsetY +
    (currentLayout.staffY + currentLayout.staffHeight / 2 - pageBounds.y) *
      scale -
    cursorHeight / 2;
  const viewBox = `${pageBounds.x} ${pageBounds.y} ${pageBounds.width} ${visibleContentHeight}`;
  const svg = score.pages[0].replace(/<svg\b([^>]*)>/, (_match, attributes) => {
    const withoutViewBox = attributes.replace(/\sviewBox="[^"]*"/, "");
    return `<svg${withoutViewBox} viewBox="${viewBox}" class="score-page-svg">`;
  });
  const cursorX =
    pageOffsetX +
    (currentLayout.x - pageBounds.x + currentLayout.width * progress) * scale;
  const cursorIsVisible =
    currentLayout.page === 0 &&
    visibleSystems.some((system) => system.systemY === currentLayout.systemY);
  const cssVariables = {
    "--page-width": `${pageBounds.width * scale}px`,
    "--page-height": `${pageWindowHeight}px`,
    "--page-offset-x": `${pageOffsetX}px`,
    "--page-offset-y": `${pageOffsetY}px`,
    "--cursor-x": `${cursorX}px`,
    "--cursor-y": `${cursorY}px`,
    "--cursor-height": `${cursorHeight}px`,
    "--score-window-height": `${visibleSheetHeight}px`,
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
        {cursorIsVisible && <PlaybackCursor />}
        <div className="measure-counter">{`Measure ${measure.number} / ${score.timeline.length} · ${score.fileName}`}</div>
        {audioSource && <Audio src={audioSource} />}
      </div>
    </div>
  );
};
