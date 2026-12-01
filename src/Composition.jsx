import { AbsoluteFill } from "remotion";
import { MusicSheet } from "./components/MusicSheet";
import "./styles/music-sheet.css";

export const MusicSheetDemo = ({ scoreData, onAudioTools }) => {
  return (
    <>
      <AbsoluteFill className="music-sheet-demo">
        <MusicSheet scoreData={scoreData} onAudioTools={onAudioTools} />
      </AbsoluteFill>
    </>
  );
};
