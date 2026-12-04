export const EditorToolbar = ({
  title,
  fileInput,
  isLoading,
  renderStatus,
  renderProgress,
  onRender,
  onPreview,
  onChoose,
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
        onClick={onPreview}
      >
        Preview Score
      </button>
      <button
        type="button"
        className="toolbar-secondary-button"
        onClick={onRender}
        disabled={
          isLoading || ["rendering", "saving"].includes(renderStatus)
        }
      >
        {renderStatus === "rendering"
          ? `Rendering ${Math.round(renderProgress * 100)}%…`
          : renderStatus === "saving"
            ? "Saving MP4…"
            : renderStatus === "ready"
              ? "MP4 saved · Render again"
              : "Render & Save MP4"}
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
