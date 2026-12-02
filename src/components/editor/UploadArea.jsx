export const UploadArea = ({
  fileInput,
  isDragging,
  isLoading,
  error,
  onChoose,
  onDragOver,
  onDragLeave,
  onDrop,
}) => (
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
      {fileInput}
      <div
        className={`upload-dropzone${isDragging ? " is-dragging" : ""}`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <div className="score-file-icon" aria-hidden="true">
          ♫
        </div>
        <div className="upload-instruction">
          {isLoading ? "Processing score…" : "Drop your score file here"}
        </div>
        <div className="score-file-subtitle">.musicxml · .xml · .mxl</div>
        <button
          type="button"
          className="import-score-button"
          onClick={onChoose}
          disabled={isLoading}
        >
          {isLoading ? "Please wait…" : "Choose MusicXML file"}
        </button>
      </div>
      {error && (
        <div className="sidebar-error" role="alert">
          {error}
        </div>
      )}
    </div>
  </main>
);
