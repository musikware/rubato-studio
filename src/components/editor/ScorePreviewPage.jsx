export const ScorePreviewPage = ({
  scoreInfo,
  scoreData,
  fileInput,
  error,
  isLoading,
  onChoose,
  onOpenWorkspace,
}) => (
  <main className="score-preview-page">
    <header className="score-preview-topbar">
      <div className="sidebar-brand">
        Rubato <span>STUDIO</span>
      </div>
      <button
        type="button"
        className="editor-launch-button"
        onClick={onOpenWorkspace}
      >
        Open Player workspace <span aria-hidden="true">→</span>
      </button>
    </header>
    <section className="score-preview-content">
      <div className="preview-eyebrow">SCORE PREVIEW</div>
      <h1>{scoreInfo.title}</h1>
      {scoreInfo.composer && (
        <p className="score-composer">{scoreInfo.composer}</p>
      )}
      <dl className="score-preview-facts">
        <div>
          <dt>File</dt>
          <dd>{scoreInfo.fileName}</dd>
        </div>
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
      <div
        className="score-page-image"
        role="img"
        aria-label={`First page of ${scoreInfo.title}`}
        dangerouslySetInnerHTML={{ __html: scoreData.pages[0] }}
      />
      {fileInput}
      <button
        className="preview-replace-button"
        type="button"
        onClick={onChoose}
        disabled={isLoading}
      >
        {isLoading ? "Processing score…" : "Upload another score"}
      </button>
      {error && (
        <div className="workspace-error" role="alert">
          {error}
        </div>
      )}
    </section>
  </main>
);
