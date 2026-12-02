import { getSoundfontNames, Soundfont } from "smplr";

const SOUND_FONT_INSTRUMENTS = getSoundfontNames();
const INSTRUMENT_ALIASES = new Map([
  ["piano", "acoustic_grand_piano"],
  ["grand_piano", "acoustic_grand_piano"],
  ["violoncello", "cello"],
  ["double_bass", "contrabass"],
  ["string", "string_ensemble_1"],
  ["strings", "string_ensemble_1"],
]);

export function getSoundfontInstrument(program, name = "") {
  const programNumber = Number(program);
  if (
    Number.isInteger(programNumber) &&
    programNumber >= 1 &&
    programNumber <= SOUND_FONT_INSTRUMENTS.length
  ) {
    return SOUND_FONT_INSTRUMENTS[programNumber - 1];
  }

  const normalizedName = String(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const alias = INSTRUMENT_ALIASES.get(normalizedName) || normalizedName;
  if (SOUND_FONT_INSTRUMENTS.includes(alias)) return alias;
  const nameMatch = SOUND_FONT_INSTRUMENTS.find(
    (candidate) =>
      normalizedName.startsWith(`${candidate}_`) ||
      normalizedName.endsWith(`_${candidate}`),
  );
  return nameMatch || "acoustic_grand_piano";
}

export function groupNotesByInstrument(noteEvents) {
  const groups = new Map();
  for (const event of noteEvents) {
    const instrument = getSoundfontInstrument(null, event.instrument);
    const events = groups.get(instrument) || [];
    events.push(event);
    groups.set(instrument, events);
  }
  return groups;
}

export function createScoreInstruments(context, noteEvents, scheduler) {
  const instrumentEvents = groupNotesByInstrument(noteEvents);
  const instruments = new Map(
    [...instrumentEvents].map(([instrument, events]) => [
      instrument,
      Soundfont(context, {
        kit: "FluidR3_GM",
        instrument,
        scheduler,
        notesToLoad: { notes: [...new Set(events.map((event) => event.midi))] },
      }),
    ]),
  );
  return { instrumentEvents, instruments };
}
