import { AbsoluteFill, Audio } from "remotion";
import { MusicSheet } from "./components/MusicSheet";
import "./styles/music-sheet.css";

export const MusicSheetDemo = ({
  scoreData,
  scoreScale,
  backgroundColor,
  textLayers = [],
  exportAudioSource,
}) => {
  return (
    <AbsoluteFill
      className="music-sheet-demo"
      style={{ backgroundColor, "--score-paper": backgroundColor }}
    >
      <MusicSheet
        scoreData={scoreData}
        scoreScale={scoreScale}
      />
      {exportAudioSource && <Audio src={exportAudioSource} />}
      {textLayers.map((layer) => (
        <div
          key={layer.id}
          className={`text-overlay-layer position-${layer.position}`}
          style={{ color: layer.color, fontSize: layer.fontSize }}
        >
          {layer.text}
        </div>
      ))}
    </AbsoluteFill>
  );
};
