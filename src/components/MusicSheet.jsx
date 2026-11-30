import {useEffect, useState} from 'react';
import {continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadMusicXml} from '../musicxml/loadMusicXml';
import {locateMeasure, parseMusicTimeline} from '../musicxml/timeline';
import {renderMusicXml} from '../verovio/renderMusicXml';
import {PlaybackCursor} from './PlaybackCursor';

const SCORE_CARD_CONTENT_WIDTH = 1704;
const SCORE_VIEWPORT_HEIGHT = 914;
const SCORE_FOCUS_RATIO = 0.4;
const PLAYBACK_CURSOR_HEIGHT = 90;

export const MusicSheet = ({src}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const [score, setScore] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    const handle = delayRender('Loading and engraving MusicXML');
    let cancelled = false;
    (async () => {
      try {
        const xml = await loadMusicXml(staticFile(src));
        const [engraving, timeline] = await Promise.all([renderMusicXml(xml), Promise.resolve(parseMusicTimeline(xml))]);
        if (!cancelled) setScore({...engraving, timeline});
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : 'Unable to render this score.'); }
      finally { continueRender(handle); }
    })();
    return () => { cancelled = true; };
  }, [src]);
  if (error) return <div className="score-message">Score could not be displayed: {error}</div>;
  if (!score) return <div className="score-message">Loading score…</div>;

  const {measure, progress} = locateMeasure(score.timeline, frame, fps);
  const layout = score.measures[measure?.index] || score.measures[0];
  if (!layout) return <div className="score-message">No measure layout was found.</div>;
  const pageSvg = score.pages[layout.page];
  const pageBounds = score.pageBounds[layout.page];
  const scale = SCORE_CARD_CONTENT_WIDTH / pageBounds.width;
  const viewportHeight = SCORE_VIEWPORT_HEIGHT;
  const targetStaffY = layout.staffY;
  const focusY = viewportHeight * SCORE_FOCUS_RATIO;
  const pageOffsetY = focusY - (targetStaffY + layout.staffHeight / 2) * scale;
  const svg = pageSvg.replace('<svg ', '<svg class="score-page-svg" ');
  const cursorX = Math.max(0, Math.min(SCORE_CARD_CONTENT_WIDTH, (layout.x + layout.width * progress) * scale));
  const cssVariables = {
    '--page-offset-y': `${pageOffsetY}px`,
    '--page-height': `${pageBounds.height * scale}px`,
    '--cursor-x': `${cursorX}px`,
    '--cursor-y': `${focusY - PLAYBACK_CURSOR_HEIGHT / 2}px`,
  };
  return <div className="music-sheet-stage">
    <div className="music-sheet-card" style={cssVariables}>
      <div className="score-viewport">
        <div className="score-page" dangerouslySetInnerHTML={{__html: svg}} />
      </div>
      <PlaybackCursor />
      <div className="measure-counter">{`Measure ${measure.number} / ${score.timeline.length}`}</div>
    </div>
  </div>;
};
