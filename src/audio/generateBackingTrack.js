import { renderOffline, Scheduler, SplendidGrandPiano } from "smplr";
import { SECONDS_PER_QUARTER } from "../musicxml/timeline";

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
      const piano = SplendidGrandPiano(context, { scheduler });
      await piano.ready;
      for (const event of noteEvents) {
        piano.start({
          note: event.midi,
          velocity: event.velocity,
          time: event.start * SECONDS_PER_QUARTER,
          duration: event.duration * SECONDS_PER_QUARTER,
        });
      }
    },
    { duration, sampleRate: SAMPLE_RATE, channels: 2 },
  );
  return rendered.toWav16();
}
