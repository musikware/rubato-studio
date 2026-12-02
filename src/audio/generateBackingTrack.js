import { renderOffline, Scheduler } from "smplr";
import { SECONDS_PER_QUARTER } from "../musicxml/timeline";
import { createScoreInstruments } from "./instruments";

const AUDIO_TAIL_SECONDS = 1.5;
const SAMPLE_RATE = 44100;

export async function generateBackingTrack(noteEvents, durationInQuarterNotes) {
  const duration =
    durationInQuarterNotes * SECONDS_PER_QUARTER + AUDIO_TAIL_SECONDS;
  const rendered = await renderOffline(
    async (context) => {
      // OfflineAudioContext renders without advancing wall-clock timers. Give
      // Smplr a lookahead covering the full score so every note is dispatched
      // to the offline audio graph before rendering starts.
      const scheduler = Scheduler(context, { lookaheadMs: duration * 1000 });
      const { instrumentEvents, instruments } = createScoreInstruments(
        context,
        noteEvents,
        scheduler,
      );
      await Promise.all(
        [...instruments.values()].map((instrument) => instrument.ready),
      );
      for (const [name, events] of instrumentEvents) {
        const instrument = instruments.get(name);
        for (const event of events) {
          instrument.start({
            note: event.midi,
            velocity: event.velocity,
            time: event.start * SECONDS_PER_QUARTER,
            duration: event.duration * SECONDS_PER_QUARTER,
          });
        }
      }
      scheduler.stop();
    },
    { duration, sampleRate: SAMPLE_RATE, channels: 2 },
  );
  return rendered.toWav16();
}
