export const TimelineDock = ({
  playerRef,
  currentFrame,
  setCurrentFrame,
  isPlaying,
  scoreData,
  durationInFrames,
  formatTime,
}) => {
  const lastFrame = Math.max(0, durationInFrames - 1);
  const frame = Math.min(currentFrame, lastFrame);
  return (
    <footer className="timeline-dock">
      <button
        type="button"
        className="timeline-play-button"
        onClick={() =>
          isPlaying ? playerRef.current?.pause() : playerRef.current?.play()
        }
        disabled={!scoreData}
        aria-label={isPlaying ? "Pause preview" : "Play preview"}
      >
        {isPlaying ? "Ⅱ" : "▶"}
      </button>
      <span className="timeline-time">
        {formatTime(frame)} / {formatTime(durationInFrames)}
      </span>
      <input
        className="timeline-scrubber"
        type="range"
        min="0"
        max={lastFrame}
        value={frame}
        onChange={(event) => {
          const nextFrame = Number(event.target.value);
          playerRef.current?.seekTo(nextFrame);
          setCurrentFrame(nextFrame);
        }}
        disabled={!scoreData}
        aria-label="Preview timeline"
      />
    </footer>
  );
};
