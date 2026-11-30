import {getVerovioToolkit} from './verovio';
import {extractNoteEvents} from './extractNoteEvents';

function prepareXml(xml) {
  const doc = new globalThis.DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid MusicXML.');
  [...doc.querySelectorAll('part > measure')].forEach((measure, index) => {
    measure.setAttribute('xml:id', `score-measure-${index + 1}`);
  });
  return new globalThis.XMLSerializer().serializeToString(doc);
}

function getMeasureLayouts(svg, page) {
  const doc = new globalThis.DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  const dims = [root.getAttribute('width'), root.getAttribute('height')].map((v) => Number.parseFloat(v));
  if (!root.hasAttribute('viewBox') && dims.every(Number.isFinite)) root.setAttribute('viewBox', `0 0 ${dims[0]} ${dims[1]}`);
  // SVG layout boxes are only available for attached elements in browsers. Measure
  // the actual Verovio groups in a temporary offscreen SVG, then remove it.
  const host = globalThis.document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
  const mountedSvg = globalThis.document.importNode(root, true);
  host.appendChild(mountedSvg);
  globalThis.document.body.appendChild(host);
  try {
    const absoluteBox = (element) => {
      if (!element) return null;
      const b = element.getBBox();
      const matrix = element.getCTM();
      if (!matrix) return {x: b.x, y: b.y, width: b.width, height: b.height};
      const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
        .map(([x, y]) => new globalThis.DOMPoint(x, y).matrixTransform(matrix));
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      return {x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys)};
    };
    const pageRect = mountedSvg.getBBox();
    const layouts = [...mountedSvg.querySelectorAll('g.measure')].map((group) => {
      const r = absoluteBox(group);
      const system = group.closest('g.system');
      const staff = system?.querySelector('g.staff');
      const sr = absoluteBox(system);
      const tr = absoluteBox(staff);
      return {id: group.id, page, x: r.x, y: r.y, width: r.width, height: r.height,
        systemY: sr?.y ?? r.y, systemHeight: sr?.height ?? r.height,
        staffY: tr?.y ?? sr?.y ?? r.y, staffHeight: tr?.height ?? 80};
    });
    return {layouts, pageBounds: {x: pageRect.x, y: pageRect.y, width: pageRect.width, height: pageRect.height}};
  } finally {
    host.remove();
  }
}

export async function renderMusicXml(xml) {
  const toolkit = await getVerovioToolkit();
  if (typeof xml !== 'string' || !xml.trim()) throw new Error('The MusicXML file is empty.');
  toolkit.setOptions({pageWidth: 2600, pageHeight: 3600, scale: 55, breaks: 'auto', svgContentBoundingBoxes: true});
  if (!toolkit.loadData(prepareXml(xml))) throw new Error('Verovio could not parse this MusicXML file.');
  const noteEvents = extractNoteEvents(toolkit);
  if (noteEvents.length === 0) throw new Error('Verovio did not find any playable pitched notes.');
  const pages = [];
  const measures = [];
  const pageBounds = [];
  for (let page = 1; page <= toolkit.getPageCount(); page++) {
    const svg = toolkit.renderToSVG(page);
    if (!svg.includes('<svg')) throw new Error('Verovio did not produce a valid SVG page.');
    pages.push(svg);
    const geometry = getMeasureLayouts(svg, page - 1);
    measures.push(...geometry.layouts);
    pageBounds.push(geometry.pageBounds);
  }
  return {pages, measures, pageBounds, noteEvents};
}
