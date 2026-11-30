export const SECONDS_PER_QUARTER = 0.6;
export const FRAMES_PER_SECOND = 30;

// MusicXML durations are expressed in divisions. A measure's longest part defines
// its span, including rests, backups between voices, pickups, and incomplete bars.
export function parseMusicTimeline(xml) {
  const doc = new globalThis.DOMParser().parseFromString(
    xml,
    "application/xml",
  );
  if (doc.querySelector("parsererror")) throw new Error("Invalid MusicXML.");
  const parts = [...doc.querySelectorAll("score-partwise > part")].map((part) =>
    [...part.children].filter((el) => el.localName === "measure"),
  );
  const measureCount = Math.max(0, ...parts.map((measures) => measures.length));
  const partDurations = parts.map((measures) => {
    let divisions = Number(
      measures[0]?.querySelector("attributes divisions")?.textContent || 1,
    );
    return measures.map((measure) => {
      let ticks = 0;
      for (const el of measure.children) {
        if (el.localName === "attributes") {
          const nextDivisions = Number(
            el.querySelector("divisions")?.textContent,
          );
          if (nextDivisions > 0) divisions = nextDivisions;
        }
        if (
          el.localName === "note" ||
          el.localName === "forward" ||
          el.localName === "backup"
        ) {
          const duration = Number(
            el.querySelector("duration")?.textContent || 0,
          );
          if (el.localName === "backup") ticks = Math.max(0, ticks - duration);
          else ticks += duration;
        }
      }
      return Math.max(ticks / divisions, 0.25);
    });
  });
  let cursor = 0;
  return Array.from({ length: measureCount }, (_, index) => {
    const duration = Math.max(
      0.25,
      ...partDurations.map((durations) => durations[index] || 0),
    );
    const measure = parts[0]?.[index];
    const item = {
      index,
      number: measure?.getAttribute("number") || String(index + 1),
      start: cursor,
      duration,
      end: cursor + duration,
    };
    cursor += duration;
    return item;
  });
}

export function locateMeasure(
  timeline,
  frame,
  fps,
  secondsPerQuarter = SECONDS_PER_QUARTER,
) {
  const time = Math.max(0, frame / fps / secondsPerQuarter);
  const measure =
    timeline.find((m) => time < m.end) || timeline[timeline.length - 1];
  return {
    measure,
    progress: measure
      ? Math.min(1, Math.max(0, (time - measure.start) / measure.duration))
      : 0,
  };
}

export function getTimelineDurationInFrames(
  timeline,
  fps = FRAMES_PER_SECOND,
  secondsPerQuarter = SECONDS_PER_QUARTER,
) {
  const totalQuarterNotes = timeline.at(-1)?.end || 0;
  return Math.ceil(totalQuarterNotes * secondsPerQuarter * fps);
}
