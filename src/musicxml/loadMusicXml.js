export async function loadMusicXml(src) {
  if (!/\.(musicxml|xml)$/i.test(src)) {
    throw new Error('Choose a .musicxml or .xml file.');
  }

  const response = await globalThis.fetch(src);
  if (!response.ok) {
    throw new Error(`Could not load MusicXML (${response.status}).`);
  }

  const xml = await response.text();
  if (!xml.trim() || !xml.includes('<')) {
    throw new Error('The file does not contain readable XML.');
  }

  return xml;
}
