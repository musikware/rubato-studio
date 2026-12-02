import { Scheduler } from "smplr";
import { SECONDS_PER_QUARTER } from "../musicxml/timeline";
import { createScoreInstruments } from "./instruments";

export function createLiveScorePlayback(noteEvents) {
  const AudioContext =
    globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContext) throw new Error("Web Audio is not available in this browser.");

  const context = new AudioContext();
  const scheduler = Scheduler(context);
  const { instrumentEvents, instruments } = createScoreInstruments(
    context,
    noteEvents,
    scheduler,
  );
  const ready = Promise.all(
    [...instruments.values()].map((instrument) => instrument.ready),
  );
  let operation = 0;
  let disposed = false;

  const stop = () => {
    operation += 1;
    for (const instrument of instruments.values()) instrument.stop();
  };

  return {
    ready,
    async playFrom(getStartQuarter, shouldContinue) {
      const currentOperation = ++operation;
      for (const instrument of instruments.values()) instrument.stop();
      await context.resume();
      await ready;
      if (
        disposed ||
        currentOperation !== operation ||
        !shouldContinue()
      ) {
        return;
      }

      const startQuarter = getStartQuarter();
      const audioStartTime = context.currentTime + 0.05;
      for (const [name, events] of instrumentEvents) {
        const instrument = instruments.get(name);
        for (const event of events) {
          const eventEnd = event.start + event.duration;
          if (eventEnd <= startQuarter) continue;
          const noteStart = Math.max(event.start, startQuarter);
          instrument.start({
            note: event.midi,
            velocity: event.velocity,
            time:
              audioStartTime +
              (noteStart - startQuarter) * SECONDS_PER_QUARTER,
            duration:
              (eventEnd - noteStart) * SECONDS_PER_QUARTER,
          });
        }
      }
    },
    stop,
    async dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      for (const instrument of instruments.values()) instrument.dispose();
      scheduler.stop();
      if (context.state !== "closed") await context.close();
    },
  };
}
