import { AbsoluteFill } from "remotion";
import { MusicSheet } from "./components/MusicSheet";
import "./styles/music-sheet.css";

export const MusicSheetDemo = ({
  scoreData,
  onAudioTools,
  scoreScale,
  backgroundColor,
  textLayers = [],
}) => {
  return (
    <AbsoluteFill
      className="music-sheet-demo"
      style={{ backgroundColor, "--score-paper": backgroundColor }}
    >
      <MusicSheet
        scoreData={scoreData}
        onAudioTools={onAudioTools}
        scoreScale={scoreScale}
      />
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
