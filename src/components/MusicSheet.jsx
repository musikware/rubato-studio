import { useEffect, useState } from "react";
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
import { locateMeasure, parseMusicTimeline } from "../musicxml/timeline";
import { renderMusicXml } from "../verovio/renderMusicXml";
import { PlaybackCursor } from "./PlaybackCursor";
import { generateBackingTrack } from "../audio/generateBackingTrack";

const GENERATED_AUDIO_PATH = "generated/backing-track.wav";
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

export const MusicSheet = ({ src }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { isRendering } = useRemotionEnvironment();
  const [score, setScore] = useState(null);
  const [error, setError] = useState(null);
  const [audioSource, setAudioSource] = useState(null);
  const [audioDownloadUrl, setAudioDownloadUrl] = useState(null);
  const [audioStatus, setAudioStatus] = useState("idle");
  const [audioError, setAudioError] = useState(null);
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
        <div className="measure-counter">{`Measure ${measure.number} / ${score.timeline.length}`}</div>
        {audioSource && <Audio src={audioSource} />}
        {!isRendering && (
          <>
            <div className="audio-tools">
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
