import { SplendidGrandPiano } from "smplr";
import { SECONDS_PER_QUARTER } from "../musicxml/timeline";

export async function startLiveScorePlayback(
  noteEvents,
  startQuarter,
  endQuarter,
) {
  const context = new globalThis.AudioContext();
  try {
    await context.resume();
    const piano = SplendidGrandPiano(context);
    await piano.ready;

    const audioStartTime = context.currentTime + 0.08;
    for (const event of noteEvents) {
      const eventEnd = event.start + event.duration;
      if (eventEnd <= startQuarter) continue;
      const noteStart = Math.max(event.start, startQuarter);
      const noteEnd = Math.min(eventEnd, endQuarter);
      if (noteEnd <= noteStart) continue;
      piano.start({
        note: event.midi,
        velocity: event.velocity,
        time: audioStartTime + (noteStart - startQuarter) * SECONDS_PER_QUARTER,
        duration: (noteEnd - noteStart) * SECONDS_PER_QUARTER,
      });
    }

    return {
      context,
      piano,
      audioStartTime,
      startQuarter,
      endQuarter,
      stop() {
        piano.stop();
        return context.close();
      },
    };
  } catch (error) {
    await context.close();
    throw error;
  }
}
