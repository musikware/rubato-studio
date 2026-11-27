
import { getVerovioToolkit } from "./verovio";

export async function renderMusicXml(xml) {
  const toolkit = await getVerovioToolkit();

  toolkit.setOptions({
    pageWidth: 1600,
    pageHeight: 1200,
    scale: 40,
    breaks: "auto",
  });

  const loaded = toolkit.loadData(xml);

  if (!loaded) {
    throw new Error("Could not load MusicXML");
  }

  const pageCount = toolkit.getPageCount();
  const pages = [];

  for (let page = 1; page <= pageCount; page++) {
    pages.push(toolkit.renderToSVG(page));
  }

  return pages;
}
