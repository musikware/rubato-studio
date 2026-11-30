import { AbsoluteFill } from "remotion";
import { MusicSheet } from "./components/MusicSheet";
import "./styles/music-sheet.css";

export const MusicSheetDemo = () => {
  return (
    <>
      <AbsoluteFill className="music-sheet-demo">
        <MusicSheet src="samples/rieding.musicxml" />
      </AbsoluteFill>
    </>
  );
};
