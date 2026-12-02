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
        .filter((item) => item.page === currentLayout.page)
        .sort((a, b) => a.systemY - b.systemY)
        .map((item) => [item.systemY, item]),
    ).values(),
  ];
  const pageBounds = score.pageBounds[currentLayout.page];
  const pageTag = score.pages[currentLayout.page].match(/<svg\b[^>]*>/)?.[0];
  const pageSvgWidth =
    Number.parseFloat(pageTag?.match(/\bwidth="([^"]+)/)?.[1]) ||
    pageBounds.width;
  const pageSvgHeight =
    Number.parseFloat(pageTag?.match(/\bheight="([^"]+)/)?.[1]) ||
    pageBounds.height;
  const viewportWidth = width * 0.97;
  // Match the score viewport's rendered height: 84% of the card's 97% height.
  const viewportHeight = height * 0.8148;
  const scale = (viewportWidth / pageBounds.width) * scoreScale;
  const activeSystemIndex = Math.max(
    0,
    pageSystems.findIndex((system) => system.systemY === currentLayout.systemY),
  );
  let windowStart = Math.max(
    0,
    Math.min(activeSystemIndex - 1, pageSystems.length - 4),
  );
  let windowEnd = Math.min(pageSystems.length, windowStart + 4);
  const maxVisibleContentHeight = viewportHeight / scale;
  while (
    windowEnd - windowStart > 1 &&
    pageSystems[windowEnd - 1].systemY +
      pageSystems[windowEnd - 1].systemHeight -
      pageSystems[windowStart].systemY >
      maxVisibleContentHeight
  ) {
    if (activeSystemIndex - windowStart < windowEnd - 1 - activeSystemIndex)
      windowEnd -= 1;
    else windowStart += 1;
  }
  const firstVisibleSystem = pageSystems[windowStart];
  const lastVisibleSystem = pageSystems[windowEnd - 1];
  const systemMargin = (firstVisibleSystem?.systemHeight || 80) * 0.2;
  const cropY = (firstVisibleSystem?.systemY ?? pageBounds.y) - systemMargin;
  const cropEnd = lastVisibleSystem
    ? lastVisibleSystem.systemY +
      lastVisibleSystem.systemHeight +
      systemMargin
    : pageBounds.y + pageBounds.height;
  const visibleContentHeight = Math.min(
    pageBounds.y + pageBounds.height - cropY,
    cropEnd - cropY,
  );
  const pageWindowHeight = visibleContentHeight * scale;
  const contentOffsetX = (viewportWidth - pageBounds.width * scale) / 2;
  const contentOffsetY = (viewportHeight - pageWindowHeight) / 2;
  const pageOffsetX = contentOffsetX - pageBounds.x * scale;
  const pageOffsetY = contentOffsetY - cropY * scale;
  const cursorHeight = currentLayout.staffHeight * scale;
  const cursorY =
    contentOffsetY +
    (currentLayout.staffY +
      currentLayout.staffHeight / 2 -
      cropY) *
      scale -
    cursorHeight / 2;
  const svg = score.pages[currentLayout.page];
  const cursorX =
    contentOffsetX +
    (currentLayout.x - pageBounds.x + currentLayout.width * progress) * scale;
  const cursorIsVisible =
    windowStart <= activeSystemIndex && activeSystemIndex < windowEnd;
  const cssVariables = {
    "--page-width": `${pageSvgWidth * scale}px`,
    "--page-height": `${pageSvgHeight * scale}px`,
    "--page-offset-x": `${pageOffsetX}px`,
    "--page-offset-y": `${pageOffsetY}px`,
    "--cursor-x": `${cursorX}px`,
    "--cursor-y": `${cursorY}px`,
    "--cursor-height": `${cursorHeight}px`,
    "--score-window-height": `${height * 0.97}px`,
  };
  return (
    <div className="music-sheet-stage">
      <div className="music-sheet-card" style={cssVariables}>
        <div className="music-score-title">
          {score.title || score.fileName}
        </div>
        <div className="score-viewport">
          <div
            className="score-page"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          {cursorIsVisible && <PlaybackCursor />}
        </div>
        <div className="measure-counter">{`Measure ${measure.number} / ${score.timeline.length} · ${score.fileName}`}</div>
        {audioSource && <Audio src={audioSource} />}
      </div>
    </div>
  );
};
