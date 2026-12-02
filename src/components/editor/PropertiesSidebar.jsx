import {
  BACKGROUND_PRESETS,
  CANVAS_PRESETS,
  TEXT_POSITIONS,
} from "./constants";

export const PropertiesSidebar = ({
  canvas,
  setCanvas,
  scoreScale,
  setScoreScale,
  backgroundColor,
  setBackgroundColor,
  textLayers,
  setTextLayers,
  scoreTitle,
  onToggleVisibility,
}) => (
  <aside className="properties-sidebar">
    <div className="properties-sidebar-heading">
      <div className="sidebar-heading">Properties</div>
      <button
        type="button"
        className="properties-icon-button"
        aria-label="Hide properties"
        title="Hide properties"
        onClick={onToggleVisibility}
      >
        <svg className="properties-icon" viewBox="0 0 20 20" aria-hidden="true">
          <rect x="2.5" y="3" width="15" height="14" rx="2" />
          <path d="M12.5 3v14M8.5 8l-2 2 2 2" />
        </svg>
      </button>
    </div>
    <section className="property-section">
      <h2>Canvas</h2>
      <div
        className="ratio-options"
        role="group"
        aria-label="Canvas aspect ratio"
      >
        {CANVAS_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className={canvas.label === preset.label ? "is-selected" : ""}
            aria-pressed={canvas.label === preset.label}
            onClick={() => setCanvas(preset)}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="property-dimensions">
        {canvas.width} × {canvas.height}px
      </div>
    </section>
    <section className="property-section">
      <h2>Score scale</h2>
      <label className="range-property">
        <span>
          Scale <b>{Math.round(scoreScale * 100)}%</b>
        </span>
        <input
          type="range"
          min="100"
          max="180"
          value={Math.round(scoreScale * 100)}
          onChange={(event) => setScoreScale(Number(event.target.value) / 100)}
        />
      </label>
    </section>
    <section className="property-section">
      <h2>Background</h2>
      <div className="background-presets">
        {BACKGROUND_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            className={`background-swatch${backgroundColor === preset.color ? " is-selected" : ""}`}
            style={{ "--swatch-color": preset.color }}
            aria-label={`${preset.name} background`}
            aria-pressed={backgroundColor === preset.color}
            title={preset.name}
            onClick={() => setBackgroundColor(preset.color)}
          />
        ))}
      </div>
      <label className="custom-color-property">
        <span>Custom color</span>
        <input
          type="color"
          value={backgroundColor}
          onChange={(event) =>
            setBackgroundColor(event.target.value.toUpperCase())
          }
        />
      </label>
    </section>
    <section className="property-section text-properties">
      <div className="property-heading-row">
        <h2>Text overlays</h2>
        <button
          type="button"
          className="add-text-button"
          onClick={() =>
            setTextLayers((layers) => [
              ...layers,
              {
                id: `${Date.now()}-${Math.random()}`,
                text: layers.length ? "Subtitle" : scoreTitle || "Title",
                fontSize: 40,
                color: "#263342",
                position: layers.length ? "bottom-center" : "top-center",
              },
            ])
          }
        >
          + Add text
        </button>
      </div>
      {textLayers.map((layer) => (
        <div className="text-layer-card" key={layer.id}>
          <div className="property-heading-row">
            <span className="text-layer-name">Text layer</span>
            <button
              type="button"
              className="remove-text-button"
              aria-label="Remove text layer"
              onClick={() =>
                setTextLayers((layers) =>
                  layers.filter((item) => item.id !== layer.id),
                )
              }
            >
              ×
            </button>
          </div>
          <label className="text-input-property">
            <span>Text</span>
            <input
              type="text"
              value={layer.text}
              onChange={(event) =>
                setTextLayers((layers) =>
                  layers.map((item) =>
                    item.id === layer.id
                      ? { ...item, text: event.target.value }
                      : item,
                  ),
                )
              }
            />
          </label>
          <div className="text-style-row">
            <label className="text-input-property">
              <span>Size</span>
              <input
                type="number"
                min="12"
                max="120"
                value={layer.fontSize}
                onChange={(event) =>
                  setTextLayers((layers) =>
                    layers.map((item) =>
                      item.id === layer.id
                        ? {
                            ...item,
                            fontSize: Math.max(
                              12,
                              Math.min(120, Number(event.target.value) || 12),
                            ),
                          }
                        : item,
                    ),
                  )
                }
              />
            </label>
            <label className="custom-color-property text-color-property">
              <span>Color</span>
              <input
                type="color"
                value={layer.color}
                onChange={(event) =>
                  setTextLayers((layers) =>
                    layers.map((item) =>
                      item.id === layer.id
                        ? { ...item, color: event.target.value }
                        : item,
                    ),
                  )
                }
              />
            </label>
          </div>
          <label className="text-input-property">
            <span>Position</span>
            <select
              value={layer.position}
              onChange={(event) =>
                setTextLayers((layers) =>
                  layers.map((item) =>
                    item.id === layer.id
                      ? { ...item, position: event.target.value }
                      : item,
                  ),
                )
              }
            >
              {TEXT_POSITIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ))}
    </section>
  </aside>
);
