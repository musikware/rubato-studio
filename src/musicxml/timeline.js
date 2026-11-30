export const SECONDS_PER_QUARTER = 0.6;
export const FRAMES_PER_SECOND = 30;

// MusicXML durations are expressed in divisions. Accumulate each part independently;
// the longest part defines the measure span (including rests and incomplete bars).
export function parseMusicTimeline(xml) {
  const doc = new globalThis.DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid MusicXML.');
  const measures = [...doc.querySelectorAll('part > measure')];
  let divisions = Number(doc.querySelector('part > measure attributes divisions')?.textContent || 1);
  let cursor = 0;
  return measures.map((measure, index) => {
    const divs = Number(measure.querySelector('attributes divisions')?.textContent);
    if (divs > 0) divisions = divs;
    let ticks = 0;
    for (const el of measure.children) {
      if (el.localName === 'attributes') {
        const d = Number(el.querySelector('divisions')?.textContent);
        if (d > 0) divisions = d;
      }
      if (el.localName === 'note' || el.localName === 'forward' || el.localName === 'backup') {
        const duration = Number(el.querySelector('duration')?.textContent || 0);
        if (el.localName === 'backup') ticks = Math.max(0, ticks - duration);
        else ticks += duration;
      }
    }
    // Duration is normalized to quarter notes and retains pickup/final-bar lengths.
    const duration = Math.max(ticks / divisions, 0.25);
    const item = {index, number: measure.getAttribute('number') || String(index + 1), start: cursor, duration, end: cursor + duration};
    cursor += duration;
    return item;
  });
}

export function locateMeasure(timeline, frame, fps, secondsPerQuarter = SECONDS_PER_QUARTER) {
  const time = Math.max(0, frame / fps / secondsPerQuarter);
  const measure = timeline.find((m) => time < m.end) || timeline[timeline.length - 1];
  return {measure, progress: measure ? Math.min(1, Math.max(0, (time - measure.start) / measure.duration)) : 0};
}

export function getTimelineDurationInFrames(timeline, fps = FRAMES_PER_SECOND, secondsPerQuarter = SECONDS_PER_QUARTER) {
  const totalQuarterNotes = timeline.at(-1)?.end || 0;
  return Math.ceil(totalQuarterNotes * secondsPerQuarter * fps);
}
