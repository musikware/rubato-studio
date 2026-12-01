export const ScoreSidebar = ({
  scoreInfo,
  fileName,
  isLoading,
  onChoose,
  audioTools,
}) => (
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
        <div className="score-file-name" title={fileName}>
          {fileName || "No score uploaded"}
        </div>
        {scoreInfo && (
          <dl className="score-metadata">
            <div>
              <dt>Measures</dt>
              <dd>{scoreInfo.measureCount}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>{scoreInfo.durationLabel}</dd>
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
          onClick={onChoose}
          disabled={isLoading}
        >
          {isLoading ? "Processing score…" : "Replace MusicXML"}
        </button>
      </div>
      {scoreInfo && audioTools && (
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
);
