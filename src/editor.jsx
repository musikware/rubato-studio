import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Player } from "@remotion/player";
import { MusicSheetDemo } from "./Composition";
import { EditorToolbar } from "./components/editor/EditorToolbar";
import { PropertiesSidebar } from "./components/editor/PropertiesSidebar";
import { ScorePreviewPage } from "./components/editor/ScorePreviewPage";
import { ScoreSidebar } from "./components/editor/ScoreSidebar";
import { TimelineDock } from "./components/editor/TimelineDock";
import { UploadArea } from "./components/editor/UploadArea";
import { CANVAS_PRESETS } from "./components/editor/constants";
import { createLiveScorePlayback } from "./audio/liveScorePlayback";
import { generateBackingTrack } from "./audio/generateBackingTrack";
import { loadMusicXml } from "./musicxml/loadMusicXml";
import {
  FRAMES_PER_SECOND,
  getTimelineDurationInFrames,
  parseMusicTimeline,
  SECONDS_PER_QUARTER,
} from "./musicxml/timeline";
import { renderMusicXml } from "./verovio/renderMusicXml";
import "./styles/editor.css";

const FPS = FRAMES_PER_SECOND;
const ACCEPTED_FILES = ".musicxml,.xml,.mxl";
const SCORE_HANDOFF_ENDPOINT = "http://127.0.0.1:4312/current-score";
const AUDIO_SAVE_ENDPOINT = "http://127.0.0.1:4312/generated-audio";
const RENDER_ENDPOINT = "http://127.0.0.1:4312/render";
const formatDuration = (seconds) => {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
};
const formatTime = (frame) => formatDuration(frame / FPS);

const Editor = () => {
  const inputRef = useRef(null);
  const playerRef = useRef(null);
  const viewRef = useRef("upload");
  const [view, setView] = useState("upload");
  const [scoreData, setScoreData] = useState(null);
  const [scoreInfo, setScoreInfo] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [playerVersion, setPlayerVersion] = useState(0);
  const [audioTools, setAudioTools] = useState(null);
  const liveAudioRef = useRef(null);
  const exportAudioUrlRef = useRef(null);
  const [liveAudioError, setLiveAudioError] = useState(null);
  const [canvas, setCanvas] = useState(CANVAS_PRESETS[0]);
  const [scoreScale, setScoreScale] = useState(1.05);
  const [showProperties, setShowProperties] = useState(true);
  const [backgroundColor, setBackgroundColor] = useState("#FAF8F2");
  const [textLayers, setTextLayers] = useState([]);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [renderStatus, setRenderStatus] = useState("idle");
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderError, setRenderError] = useState("");
  viewRef.current = view;

  useEffect(() => {
    const restoreView = () => {
      const nextView = window.location.hash.slice(1);
      if (scoreData && ["preview", "workspace"].includes(nextView))
        setView(nextView);
      else setView("upload");
    };
    window.addEventListener("popstate", restoreView);
    return () => window.removeEventListener("popstate", restoreView);
  }, [scoreData]);

  const generateExportWav = useCallback(async () => {
    if (!scoreData || audioTools?.status === "generating") return;
    setAudioTools({ status: "generating", error: null, downloadUrl: null });
    try {
      const blob = await generateBackingTrack(
        scoreData.noteEvents,
        scoreData.timeline.at(-1)?.end || 0,
      );
      if (exportAudioUrlRef.current)
        URL.revokeObjectURL(exportAudioUrlRef.current);
      const downloadUrl = URL.createObjectURL(blob);
      exportAudioUrlRef.current = downloadUrl;
      setAudioTools({ status: "saving", error: null, downloadUrl });
      const response = await fetch(AUDIO_SAVE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "audio/wav" },
        body: blob,
      });
      if (!response.ok) throw new Error(await response.text());
      setAudioTools({ status: "ready", error: null, downloadUrl });
    } catch (audioError) {
      setAudioTools((current) => ({
        ...current,
        status: "error",
        error:
          audioError instanceof Error
            ? audioError.message
            : "Could not prepare the export WAV.",
      }));
    }
  }, [scoreData, audioTools?.status]);

  const renderVideo = useCallback(async () => {
    if (!scoreData || ["rendering", "saving"].includes(renderStatus)) return;
    if (!window.showSaveFilePicker) {
      setRenderStatus("error");
      setRenderError(
        "Choose an MP4 destination in a browser that supports the save-file picker.",
      );
      return;
    }
    let fileHandle;
    try {
      fileHandle = await window.showSaveFilePicker({
        suggestedName: `${(scoreInfo?.title || "rubato-studio").replace(/[\\/:*?\"<>|]/g, "-")}.mp4`,
        types: [
          {
            description: "MP4 video",
            accept: { "video/mp4": [".mp4"] },
          },
        ],
      });
    } catch (pickerError) {
      if (pickerError instanceof DOMException && pickerError.name === "AbortError")
        return;
      setRenderStatus("error");
      setRenderError(
        pickerError instanceof Error
          ? pickerError.message
          : "Could not choose an MP4 destination.",
      );
      return;
    }
    setRenderError("");
    setRenderStatus("rendering");
    setRenderProgress(0);
    try {
      const audioStatusResponse = await fetch(
        "http://127.0.0.1:4312/generated-audio/status",
        { cache: "no-store" },
      );
      const audioStatus = audioStatusResponse.ok
        ? await audioStatusResponse.json()
        : { available: false };
      const inputProps = {
        scoreData,
        canvas,
        scoreScale,
        backgroundColor,
        textLayers,
        exportAudioSource: audioStatus.available
          ? "http://127.0.0.1:4312/generated-audio"
          : null,
      };
      const startResponse = await fetch(RENDER_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inputProps }),
      });
      if (!startResponse.ok) throw new Error(await startResponse.text());
      while (true) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        const statusResponse = await fetch(`${RENDER_ENDPOINT}/status`, {
          cache: "no-store",
        });
        if (!statusResponse.ok) throw new Error("Could not check render status.");
        const result = await statusResponse.json();
        setRenderProgress(result.progress || 0);
        if (result.status === "ready") break;
        if (result.status === "error")
          throw new Error(result.error || "Video render failed.");
      }
      setRenderStatus("saving");
      const videoResponse = await fetch(`${RENDER_ENDPOINT}/video`);
      if (!videoResponse.ok || !videoResponse.body)
        throw new Error("Could not retrieve the rendered MP4.");
      const writable = await fileHandle.createWritable();
      await videoResponse.body.pipeTo(writable);
      setRenderStatus("ready");
    } catch (renderFailure) {
      setRenderStatus("error");
      setRenderError(
        renderFailure instanceof Error
          ? renderFailure.message
          : "Could not render the video.",
      );
    }
  }, [scoreData, scoreInfo?.title, renderStatus, canvas, scoreScale, backgroundColor, textLayers]);

  useEffect(() => {
    setAudioTools(null);
    setLiveAudioError(null);
    setRenderStatus("idle");
    setRenderProgress(0);
    setRenderError("");
    return () => {
      if (exportAudioUrlRef.current) {
        URL.revokeObjectURL(exportAudioUrlRef.current);
        exportAudioUrlRef.current = null;
      }
    };
  }, [scoreData]);

  useEffect(() => {
    if (!scoreData) return;
    let engine;
    try {
      engine = createLiveScorePlayback(scoreData.noteEvents);
      liveAudioRef.current = engine;
      engine.ready.catch((audioError) => {
        if (liveAudioRef.current === engine) {
          setLiveAudioError(
            audioError instanceof Error
              ? audioError.message
              : "Could not load piano samples for preview.",
          );
        }
      });
    } catch (audioError) {
      setLiveAudioError(
        audioError instanceof Error
          ? audioError.message
          : "Could not initialize audio preview.",
      );
      return;
    }
    return () => {
      if (liveAudioRef.current === engine) liveAudioRef.current = null;
      void engine.dispose();
    };
  }, [scoreData]);

  useEffect(() => {
    if (!scoreData) return;
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(SCORE_HANDOFF_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...scoreData,
            canvas,
            scoreScale,
            backgroundColor,
            textLayers,
          }),
        });
        if (!response.ok) throw new Error(await response.text());
      } catch (saveError) {
        setError(
          `Preview updated. Could not save the score for rendering: ${saveError instanceof Error ? saveError.message : "local score service unavailable"}`,
        );
      }
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [scoreData, canvas, scoreScale, backgroundColor, textLayers]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !scoreData || view !== "workspace") return;
    let previewIsPlaying = false;
    let previewRequest = 0;
    let requestedFrame = player.getCurrentFrame();
    const onFrameUpdate = (event) => {
      requestedFrame = event.detail.frame;
      setCurrentFrame(requestedFrame);
    };
    const startAudioAt = (frame) => {
      if (Number.isFinite(frame)) requestedFrame = frame;
      previewIsPlaying = true;
      setIsPlaying(true);
      setLiveAudioError(null);
      const request = ++previewRequest;
      const engine = liveAudioRef.current;
      if (!engine) return;
      const frameToQuarter = (nextFrame) =>
        nextFrame / FPS / SECONDS_PER_QUARTER;
      engine
        .playFrom(
          () => frameToQuarter(requestedFrame),
          () => previewIsPlaying && request === previewRequest,
        )
        .catch((audioError) => {
          if (request !== previewRequest) return;
          previewIsPlaying = false;
          setIsPlaying(false);
          player.pause();
          setLiveAudioError(
            audioError instanceof Error
              ? audioError.message
              : "Audio preview failed.",
          );
        });
    };
    const stopAudio = () => {
      previewIsPlaying = false;
      previewRequest += 1;
      liveAudioRef.current?.stop();
    };
    const onPlay = () => startAudioAt(player.getCurrentFrame());
    const onPause = () => {
      setIsPlaying(false);
      stopAudio();
    };
    const onSeeked = (event) => {
      requestedFrame = event.detail.frame;
      setCurrentFrame(requestedFrame);
      if (previewIsPlaying) startAudioAt(requestedFrame);
      else liveAudioRef.current?.stop();
    };
    const onEnded = () => {
      setIsPlaying(false);
      stopAudio();
    };
    player.addEventListener("frameupdate", onFrameUpdate);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);
    player.addEventListener("seeked", onSeeked);
    player.addEventListener("ended", onEnded);
    return () => {
      stopAudio();
      player.removeEventListener("frameupdate", onFrameUpdate);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
      player.removeEventListener("seeked", onSeeked);
      player.removeEventListener("ended", onEnded);
    };
  }, [playerVersion, view, scoreData]);

  const importFile = async (file) => {
    if (!file) return;
    setError("");
    setIsLoading(true);
    try {
      const xml = await loadMusicXml(file);
      const timeline = parseMusicTimeline(xml);
      if (!timeline.length)
        throw new Error("The MusicXML file has no measures.");
      const engraving = await renderMusicXml(xml);
      const durationSeconds = (timeline.at(-1)?.end || 0) * SECONDS_PER_QUARTER;
      const document = new DOMParser().parseFromString(xml, "application/xml");
      const title =
        document.querySelector("work > work-title")?.textContent?.trim() ||
        document.querySelector("movement-title")?.textContent?.trim() ||
        file.name.replace(/\.(musicxml|mxl|xml)$/i, "");
      const composer =
        [...document.querySelectorAll("identification > creator")]
          .find(
            (creator) =>
              creator.getAttribute("type")?.toLowerCase() === "composer",
          )
          ?.textContent?.trim() || "";
      const data = { ...engraving, timeline, fileName: file.name, title };
      setScoreData(data);
      setScoreInfo({
        fileName: file.name,
        title,
        composer,
        measureCount: timeline.length,
        durationSeconds,
        durationLabel: formatDuration(durationSeconds),
        pageCount: engraving.pages.length,
        durationInFrames: getTimelineDurationInFrames(timeline, FPS),
      });
      setPlayerVersion((version) => version + 1);
      const nextView =
        viewRef.current === "workspace" ? "workspace" : "preview";
      setView(nextView);
      window.history.pushState({ view: nextView }, "", `#${nextView}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to render this score.");
    } finally {
      setIsLoading(false);
    }
  };

  const navigateTo = (nextView) => {
    setError("");
    setView(nextView);
    window.history.pushState({ view: nextView }, "", `#${nextView}`);
  };
  const chooseFile = () => inputRef.current?.click();
  const fileInput = (
    <input
      ref={inputRef}
      className="visually-hidden"
      type="file"
      accept={ACCEPTED_FILES}
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        importFile(file);
      }}
    />
  );

  if (view === "upload") {
    return (
      <UploadArea
        fileInput={fileInput}
        isDragging={isDragging}
        isLoading={isLoading}
        error={error}
        onChoose={chooseFile}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setIsDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          importFile(event.dataTransfer.files?.[0]);
        }}
      />
    );
  }

  if (view === "preview" && scoreInfo && scoreData) {
    return (
      <ScorePreviewPage
        scoreInfo={scoreInfo}
        scoreData={scoreData}
        fileInput={fileInput}
        error={error}
        isLoading={isLoading}
        onChoose={chooseFile}
        onOpenWorkspace={() => navigateTo("workspace")}
      />
    );
  }

  const durationInFrames = scoreInfo?.durationInFrames || FPS * 60;
  const workspaceBusy =
    isLoading || ["rendering", "saving"].includes(renderStatus);

  return (
    <div
      className={`editor-shell${showProperties ? "" : " properties-hidden"}`}
    >
      <ScoreSidebar
        scoreInfo={scoreInfo}
        fileName={scoreInfo?.fileName}
        isLoading={workspaceBusy}
        onChoose={chooseFile}
        audioTools={
          scoreInfo
            ? {
                status: audioTools?.status || "idle",
                error: audioTools?.error || liveAudioError,
                downloadUrl: audioTools?.downloadUrl,
                generate: generateExportWav,
              }
            : null
        }
      />
      <main className="preview-workspace">
        <EditorToolbar
          title={scoreInfo?.title}
          fileInput={fileInput}
          isLoading={workspaceBusy}
          renderStatus={renderStatus}
          renderProgress={renderProgress}
          onRender={renderVideo}
          onPreview={() => navigateTo("preview")}
          onChoose={chooseFile}
        />
        {(error || renderError) && (
          <div className="workspace-error" role="alert">
            {renderError || error}
          </div>
        )}
        <div className="player-container">
          <Player
            key={playerVersion}
            ref={playerRef}
            component={MusicSheetDemo}
            durationInFrames={durationInFrames}
            fps={FPS}
            compositionWidth={canvas.width}
            compositionHeight={canvas.height}
            acknowledgeRemotionLicense
            inputProps={{
              scoreData,
              scoreScale,
              backgroundColor,
              textLayers,
            }}
            style={{
              width: `min(100%, calc((100dvh - 190px) * ${canvas.width / canvas.height}))`,
              aspectRatio: `${canvas.width} / ${canvas.height}`,
            }}
          />
        </div>
        {scoreInfo && (
          <div className="preview-caption">
            {scoreInfo.measureCount} measures · {scoreInfo.durationLabel}
            {scoreInfo.composer ? ` · ${scoreInfo.composer}` : ""}
          </div>
        )}
        {!showProperties && (
          <button
            type="button"
            className="properties-reopen-button"
            aria-label="Show properties"
            title="Show properties"
            onClick={() => setShowProperties(true)}
          >
            <svg className="properties-icon" viewBox="0 0 20 20" aria-hidden="true">
              <rect x="2.5" y="3" width="15" height="14" rx="2" />
              <path d="M7.5 3v14M11.5 8l2 2-2 2" />
            </svg>
          </button>
        )}
      </main>
      <PropertiesSidebar
        canvas={canvas}
        setCanvas={setCanvas}
        scoreScale={scoreScale}
        setScoreScale={setScoreScale}
        backgroundColor={backgroundColor}
        setBackgroundColor={setBackgroundColor}
        textLayers={textLayers}
        setTextLayers={setTextLayers}
        scoreTitle={scoreInfo?.title}
        onToggleVisibility={() => setShowProperties(false)}
      />
      <TimelineDock
        playerRef={playerRef}
        currentFrame={currentFrame}
        setCurrentFrame={setCurrentFrame}
        isPlaying={isPlaying}
        scoreData={scoreData}
        durationInFrames={durationInFrames}
        formatTime={formatTime}
      />
    </div>
  );
};

createRoot(document.getElementById("root")).render(<Editor />);
