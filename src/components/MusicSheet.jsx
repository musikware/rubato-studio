import { useEffect, useRef, useState } from "react";
import {
  Audio,
  Interactive,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import { loadMusicXml } from "../musicxml/loadMusicXml";
import {
  locateMeasure,
  parseMusicTimeline,
  SECONDS_PER_QUARTER,
} from "../musicxml/timeline";
import { renderMusicXml } from "../verovio/renderMusicXml";
import { PlaybackCursor } from "./PlaybackCursor";
import { generateBackingTrack } from "../audio/generateBackingTrack";
import { startLiveScorePlayback } from "../audio/liveScorePlayback";

const GENERATED_AUDIO_PATH = "generated/backing-track.wav";
const AUDIO_SAVE_ENDPOINT = "http://localhost:4312/generated-audio";
const SCORE_CARD_CONTENT_WIDTH = 1704;
const SCORE_VIEWPORT_HEIGHT = 914;
const SCORE_FOCUS_RATIO = 0.4;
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

export const MusicSheet = ({ src }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { isRendering } = useRemotionEnvironment();
  const audioPlayer = useRef(null);
  const playRequest = useRef(0);
  const [score, setScore] = useState(null);
  const [error, setError] = useState(null);
  const [audioSource, setAudioSource] = useState(null);
  const [audioDownloadUrl, setAudioDownloadUrl] = useState(null);
  const [audioStatus, setAudioStatus] = useState("idle");
  const [audioError, setAudioError] = useState(null);
  const [previewFrame, setPreviewFrame] = useState(0);
  const [manualPreview, setManualPreview] = useState(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  useEffect(() => {
    const handle = delayRender("Loading score and generating backing audio", {
      timeoutInMilliseconds: 240000,
    });
    let cancelled = false;
    (async () => {
      try {
        const xml = await loadMusicXml(staticFile(src));
        const timeline = parseMusicTimeline(xml);
        const engraving = await renderMusicXml(xml);
        if (cancelled) return;
        setScore({ ...engraving, timeline });
        const audioPath = staticFile(GENERATED_AUDIO_PATH);
        const response = await globalThis.fetch(audioPath);
        if (isRendering || !response.ok) {
          const wav = await generateBackingTrack(
            engraving.noteEvents,
            timeline.at(-1)?.end || 0,
          );
          await saveGeneratedWav(wav);
          if (!cancelled) setAudioSource(AUDIO_SAVE_ENDPOINT);
        } else {
          if (!cancelled) setAudioSource(audioPath);
        }
      } catch (e) {
        if (!cancelled)
          setError(
            e instanceof Error ? e.message : "Unable to render this score.",
          );
      } finally {
        continueRender(handle);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src, isRendering]);

  useEffect(
    () => () => {
      if (audioDownloadUrl) URL.revokeObjectURL(audioDownloadUrl);
    },
    [audioDownloadUrl],
  );

  useEffect(() => {
    if (!isPreviewPlaying) return undefined;
    let animationFrame;
    const updatePlayhead = () => {
      const playback = audioPlayer.current;
      if (!playback) return;
      const elapsedSeconds = Math.max(
        0,
        playback.context.currentTime - playback.audioStartTime,
      );
      const currentQuarter =
        playback.startQuarter + elapsedSeconds / SECONDS_PER_QUARTER;
      setPreviewFrame(currentQuarter * SECONDS_PER_QUARTER * fps);
      if (currentQuarter >= playback.endQuarter) {
        audioPlayer.current = null;
        playback.stop();
        setIsPreviewPlaying(false);
        return;
      }
      animationFrame = requestAnimationFrame(updatePlayhead);
    };
    animationFrame = requestAnimationFrame(updatePlayhead);
    return () => cancelAnimationFrame(animationFrame);
  }, [isPreviewPlaying, fps]);

  const playPreview = async () => {
    if (!score || isPreviewLoading || isPreviewPlaying) return;
    const startFrame = manualPreview ? previewFrame : frame;
    const startQuarter = startFrame / fps / SECONDS_PER_QUARTER;
    const requestId = playRequest.current + 1;
    playRequest.current = requestId;
    setManualPreview(true);
    setPreviewFrame(startFrame);
    setIsPreviewLoading(true);
    setAudioError(null);
    try {
      const playback = await startLiveScorePlayback(
        score.noteEvents,
        startQuarter,
        score.timeline.at(-1)?.end || 0,
      );
      if (playRequest.current !== requestId) {
        await playback.stop();
        return;
      }
      audioPlayer.current = playback;
      setIsPreviewLoading(false);
      setIsPreviewPlaying(true);
    } catch (e) {
      setIsPreviewLoading(false);
      setAudioError(
        e instanceof Error ? e.message : "The piano instrument could not load.",
      );
    }
  };

  const stopPreview = async () => {
    playRequest.current += 1;
    const playback = audioPlayer.current;
    audioPlayer.current = null;
    if (playback) {
      const elapsedSeconds = Math.max(
        0,
        playback.context.currentTime - playback.audioStartTime,
      );
      setPreviewFrame(
        (playback.startQuarter + elapsedSeconds / SECONDS_PER_QUARTER) *
          SECONDS_PER_QUARTER *
          fps,
      );
      await playback.stop();
    }
    setManualPreview(true);
    setIsPreviewLoading(false);
    setIsPreviewPlaying(false);
  };

  const generateAudio = async () => {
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
  };
  if (error)
    return (
      <div className="score-message">Score could not be displayed: {error}</div>
    );
  if (!score) return <div className="score-message">Loading score…</div>;

  const activeFrame = !isRendering && manualPreview ? previewFrame : frame;
  const { measure, progress } = locateMeasure(score.timeline, activeFrame, fps);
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
        <div className="measure-counter">{`Measure ${measure.number} / ${score.timeline.length}`}</div>
        {audioSource &&
          (isRendering || (!isPreviewPlaying && !isPreviewLoading)) && (
            <Audio src={audioSource} />
          )}
        {!isRendering && (
          <>
            <div className="audio-tools">
              <Interactive.Button
                type="button"
                name="Play score audio"
                className="audio-button"
                onClick={playPreview}
                disabled={!score || isPreviewPlaying || isPreviewLoading}
              >
                {isPreviewLoading ? "Loading piano…" : "Play"}
              </Interactive.Button>
              <Interactive.Button
                type="button"
                name="Stop score audio"
                className="audio-button"
                onClick={stopPreview}
                disabled={!isPreviewPlaying && !isPreviewLoading}
                hidden
              >
                Stop
              </Interactive.Button>
              <Interactive.Button
                type="button"
                name="Generate WAV"
                className="audio-button audio-generate"
                onClick={generateAudio}
                disabled={audioStatus === "generating"}
              >
                {audioStatus === "generating"
                  ? "Generating audio…"
                  : audioStatus === "ready"
                    ? "Regenerate WAV"
                    : "Generate WAV"}
              </Interactive.Button>
              {audioDownloadUrl && (
                <a
                  className="audio-download"
                  href={audioDownloadUrl}
                  download="rubato-backing-track.wav"
                >
                  Download WAV
                </a>
              )}
              {audioError && <span className="audio-error">{audioError}</span>}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
