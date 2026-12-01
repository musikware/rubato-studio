import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Player } from "@remotion/player";
import { MusicSheetDemo } from "./Composition";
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

const formatDuration = (seconds) => {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
};

const Editor = () => {
  const inputRef = useRef(null);
  const viewRef = useRef("upload");
  const [view, setView] = useState("upload");
  const [scoreData, setScoreData] = useState(null);
  const [scoreInfo, setScoreInfo] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [playerVersion, setPlayerVersion] = useState(0);
  const [audioTools, setAudioTools] = useState(null);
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

  const onAudioTools = useCallback((tools) => setAudioTools(tools), []);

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
      const data = { ...engraving, timeline, fileName: file.name };
      setScoreData(data);
      setScoreInfo({
        fileName: file.name,
        title,
        composer,
        measureCount: timeline.length,
        durationSeconds,
        pageCount: engraving.pages.length,
        durationInFrames: getTimelineDurationInFrames(timeline, FPS),
      });
      setPlayerVersion((version) => version + 1);
      const nextView = viewRef.current === "workspace" ? "workspace" : "preview";
      setView(nextView);
      window.history.pushState({ view: nextView }, "", `#${nextView}`);

      try {
        const handoff = await fetch(SCORE_HANDOFF_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        if (!handoff.ok)
          throw new Error((await handoff.text()) || handoff.statusText);
      } catch (saveError) {
        setError(
          `Preview updated. Could not save the score for rendering: ${saveError instanceof Error ? saveError.message : "local score service unavailable"}`,
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to render this score.");
    } finally {
      setIsLoading(false);
    }
  };

  const chooseFile = () => inputRef.current?.click();
  const navigateTo = (nextView) => {
    setError("");
    setView(nextView);
    window.history.pushState({ view: nextView }, "", `#${nextView}`);
  };

  const scoreFileInput = (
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
      <main className="upload-page">
        <div className="upload-card">
          <div className="sidebar-brand">
            Rubato <span>STUDIO</span>
          </div>
          <div className="preview-eyebrow">SCORE IMPORT</div>
          <h1>Upload a MusicXML score</h1>
          <p className="upload-description">
            Choose a score to preview it, then open it in the Player workspace.
          </p>
          {scoreFileInput}
          <div
            className={`upload-dropzone${isDragging ? " is-dragging" : ""}`}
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
          >
            <div className="score-file-icon" aria-hidden="true">♫</div>
            <div className="upload-instruction">
              {isLoading ? "Processing score…" : "Drop your score file here"}
            </div>
            <div className="score-file-subtitle">.musicxml · .xml · .mxl</div>
            <button
              type="button"
              className="import-score-button"
              onClick={chooseFile}
              disabled={isLoading}
            >
              {isLoading ? "Please wait…" : "Choose MusicXML file"}
            </button>
          </div>
          {error && <div className="sidebar-error" role="alert">{error}</div>}
        </div>
      </main>
    );
  }

  if (view === "preview" && scoreInfo && scoreData) {
    return (
      <main className="score-preview-page">
        <header className="score-preview-topbar">
          <div className="sidebar-brand">Rubato <span>STUDIO</span></div>
          <button
            type="button"
            className="editor-launch-button"
            onClick={() => navigateTo("workspace")}
          >
            Open Player workspace <span aria-hidden="true">→</span>
          </button>
        </header>
        <section className="score-preview-content">
          <div className="preview-eyebrow">SCORE PREVIEW</div>
          <h1>{scoreInfo.title}</h1>
          {scoreInfo.composer && <p className="score-composer">{scoreInfo.composer}</p>}
          <dl className="score-preview-facts">
            <div><dt>File</dt><dd>{scoreInfo.fileName}</dd></div>
            <div><dt>Measures</dt><dd>{scoreInfo.measureCount}</dd></div>
            <div><dt>Duration</dt><dd>{formatDuration(scoreInfo.durationSeconds)}</dd></div>
            <div><dt>Pages</dt><dd>{scoreInfo.pageCount}</dd></div>
          </dl>
          <div
            className="score-page-image"
            role="img"
            aria-label={`First page of ${scoreInfo.title}`}
            dangerouslySetInnerHTML={{ __html: scoreData.pages[0] }}
          />
          {scoreFileInput}
          <button
            className="preview-replace-button"
            type="button"
            onClick={chooseFile}
            disabled={isLoading}
          >
            {isLoading ? "Processing score…" : "Upload another score"}
          </button>
          {error && <div className="workspace-error" role="alert">{error}</div>}
        </section>
      </main>
    );
  }

  return (
    <div className="editor-shell">
      <aside className="project-sidebar">
        <div className="sidebar-brand">
          Rubato <span>STUDIO</span>
        </div>
        <div className="sidebar-heading">Remotion Workspace</div>
        <section className="asset-section">
          <div className="section-title-row">
            <h1>Score</h1>
            <span className="asset-kind">MUSICXML</span>
          </div>
          <div className="score-asset-card">
            <div className="score-file-icon" aria-hidden="true">
              ♫
            </div>
            <div className="score-file-name" title={scoreInfo?.fileName}>
              {scoreInfo?.fileName || "No score uploaded"}
            </div>
            {scoreInfo && (
              <dl className="score-metadata">
                <div>
                  <dt>Measures</dt>
                  <dd>{scoreInfo.measureCount}</dd>
                </div>
                <div>
                  <dt>Duration</dt>
                  <dd>{formatDuration(scoreInfo.durationSeconds)}</dd>
                </div>
                <div>
                  <dt>Pages</dt>
                  <dd>{scoreInfo.pageCount}</dd>
                </div>
              </dl>
            )}
            <button
              type="button"
              className="import-score-button"
              onClick={chooseFile}
              disabled={isLoading}
            >
              {isLoading ? "Processing score…" : "Replace MusicXML"}
            </button>
          </div>
          {scoreData && audioTools && (
            <div className="score-audio-tools">
              <button
                type="button"
                className="import-score-button"
                onClick={audioTools.generate}
                disabled={audioTools.status === "generating"}
              >
                {audioTools.status === "generating"
                  ? "Generating WAV…"
                  : audioTools.status === "ready"
                    ? "Regenerate WAV"
                    : "Generate WAV"}
              </button>
              {audioTools.downloadUrl && (
                <a
                  className="download-wav-link"
                  href={audioTools.downloadUrl}
                  download="rubato-backing-track.wav"
                >
                  Download WAV
                </a>
              )}
              {audioTools.error && (
                <div className="sidebar-error" role="alert">
                  {audioTools.error}
                </div>
              )}
            </div>
          )}
        </section>
        <div className="sidebar-footnote">
          {scoreInfo?.title || "Upload a score to preview it here."}
        </div>
      </aside>

      <main className="preview-workspace">
        <header className="preview-header">
          <div>
            <div className="preview-eyebrow">REMOTION WORKSPACE</div>
            <div className="preview-title">{scoreInfo?.title || "Music Sheet"}</div>
          </div>
          <div className="workspace-toolbar-actions">
            {scoreFileInput}
            <button
              type="button"
              className="toolbar-secondary-button"
              onClick={() => navigateTo("preview")}
            >
              Preview Score
            </button>
            <button
              type="button"
              className="toolbar-upload-button"
              onClick={chooseFile}
              disabled={isLoading}
            >
              {isLoading ? "Processing score…" : "Upload MusicXML"}
            </button>
          </div>
        </header>
        {error && (
          <div className="workspace-error" role="alert">
            {error}
          </div>
        )}
        <div className="player-container">
          <Player
            key={playerVersion}
            component={MusicSheetDemo}
            durationInFrames={scoreInfo?.durationInFrames || FPS * 60}
            fps={FPS}
            compositionWidth={1920}
            compositionHeight={1080}
            controls
            acknowledgeRemotionLicense
            inputProps={{ scoreData, onAudioTools }}
            style={{ width: "100%", aspectRatio: "16 / 9" }}
          />
        </div>
        {scoreInfo && (
          <div className="preview-caption">
            {scoreInfo.measureCount} measures · {formatDuration(scoreInfo.durationSeconds)}
            {scoreInfo.composer ? ` · ${scoreInfo.composer}` : ""}
          </div>
        )}
      </main>
    </div>
  );
};

createRoot(document.getElementById("root")).render(<Editor />);
