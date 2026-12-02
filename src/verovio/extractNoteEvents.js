export function extractNoteEvents(toolkit, noteInstruments = new Map()) {
  const timemap = toolkit.renderToTimemap();
  toolkit.renderToMIDI();

  const noteStarts = new Map();
  const noteEvents = [];
  for (const point of timemap) {
    for (const id of point.off || []) {
      const start = noteStarts.get(id);
      if (!start) continue;
      const midi = Number(toolkit.getMIDIValuesForElement(id).pitch);
      const duration = point.qstamp - start.quarter;
      if (Number.isFinite(midi) && duration > 0) {
        noteEvents.push({
          midi,
          start: start.quarter,
          duration,
          velocity: 78,
          instrument: noteInstruments.get(id) || 'acoustic_grand_piano',
        });
      }
      noteStarts.delete(id);
    }
    for (const id of point.on || []) {
      noteStarts.set(id, {quarter: point.qstamp});
    }
  }
  return noteEvents.sort((a, b) => a.start - b.start || a.midi - b.midi);
}
