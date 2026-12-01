export const EditorToolbar = ({
  title,
  fileInput,
  isLoading,
  onPreview,
  onChoose,
  showProperties,
  onToggleProperties,
}) => (
  <header className="preview-header">
    <div>
      <div className="preview-eyebrow">REMOTION WORKSPACE</div>
      <div className="preview-title">{title || "Music Sheet"}</div>
    </div>
    <div className="workspace-toolbar-actions">
      {fileInput}
      <button
        type="button"
        className="toolbar-secondary-button"
        aria-pressed={showProperties}
        onClick={onToggleProperties}
      >
        {showProperties ? "Hide properties" : "Show properties"}
      </button>
      <button
        type="button"
        className="toolbar-secondary-button"
        onClick={onPreview}
      >
        Preview Score
      </button>
      <button
        type="button"
        className="toolbar-upload-button"
        onClick={onChoose}
        disabled={isLoading}
      >
        {isLoading ? "Processing score…" : "Upload MusicXML"}
      </button>
    </div>
  </header>
);
