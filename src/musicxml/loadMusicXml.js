const readZipEntry = async (bytes, view, entry) => {
  const offset = entry.localOffset;
  if (view.getUint32(offset, true) !== 0x04034b50) {
    throw new Error("The MXL archive contains an invalid ZIP entry.");
  }
  const nameLength = view.getUint16(offset + 26, true);
  const extraLength = view.getUint16(offset + 28, true);
  const start = offset + 30 + nameLength + extraLength;
  const compressed = bytes.slice(start, start + entry.compressedSize);
  if (entry.method === 0) return compressed;
  if (entry.method !== 8 || typeof globalThis.DecompressionStream === "undefined") {
    throw new Error("This MXL archive uses an unsupported compression method.");
  }
  const stream = new globalThis.Blob([compressed])
    .stream()
    .pipeThrough(new globalThis.DecompressionStream("deflate-raw"));
  return new Uint8Array(await new globalThis.Response(stream).arrayBuffer());
};

const readMxl = async (file) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let endOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      endOffset = i;
      break;
    }
  }
  if (endOffset < 0) throw new Error("The MXL file is not a valid ZIP archive.");
  const entries = new Map();
  const count = view.getUint16(endOffset + 10, true);
  let cursor = view.getUint32(endOffset + 16, true);
  const decoder = new globalThis.TextDecoder();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error("The MXL archive has an invalid directory.");
    }
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.slice(cursor + 46, cursor + 46 + nameLength));
    entries.set(name, { method, compressedSize, localOffset });
    cursor += 46 + nameLength + extraLength + commentLength;
  }

  const containerEntry = entries.get("META-INF/container.xml");
  if (!containerEntry) throw new Error("The MXL archive has no META-INF/container.xml.");
  const containerBytes = await readZipEntry(bytes, view, containerEntry);
  const containerXml = decoder.decode(containerBytes);
  const container = new globalThis.DOMParser().parseFromString(containerXml, "application/xml");
  if (container.querySelector("parsererror")) {
    throw new Error("The MXL container.xml file is invalid.");
  }
  const rootfile = [...container.getElementsByTagName("*")].find(
    (element) => element.localName === "rootfile" && element.getAttribute("full-path"),
  );
  const scorePath = rootfile?.getAttribute("full-path");
  const scoreEntry = scorePath && entries.get(scorePath);
  if (!scoreEntry) throw new Error("The MXL container does not point to a score file.");
  return decoder.decode(await readZipEntry(bytes, view, scoreEntry));
};

export async function loadMusicXml(file) {
  if (!(file instanceof globalThis.File)) throw new Error("Choose a MusicXML file to upload.");
  if (!/\.(musicxml|xml|mxl)$/i.test(file.name)) {
    throw new Error("Choose a .musicxml, .xml, or .mxl file.");
  }
  const xml = file.name.toLowerCase().endsWith(".mxl")
    ? await readMxl(file)
    : await file.text();
  if (!xml.trim() || !xml.includes("<")) {
    throw new Error("The file does not contain readable MusicXML.");
  }
  return xml;
}
