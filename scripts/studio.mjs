import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const wavPath = path.join(
  projectRoot,
  "public",
  "generated",
  "backing-track.wav",
);
const maxUploadBytes = 100 * 1024 * 1024;

const server = createServer(async (request, response) => {
  const origin = request.headers.origin || "";
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
  }
  response.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (request.method === "OPTIONS") {
    response.writeHead(204).end();
    return;
  }
  if (request.method === "GET" && request.url === "/generated-audio") {
    try {
      const wav = await readFile(wavPath);
      response
        .writeHead(200, {
          "Content-Type": "audio/wav",
          "Content-Length": wav.length,
          "Cache-Control": "no-store",
        })
        .end(wav);
    } catch {
      response
        .writeHead(404)
        .end("Generate the WAV from the Studio preview first.");
    }
    return;
  }
  if (
    request.method !== "POST" ||
    request.url !== "/generated-audio" ||
    request.headers["content-type"] !== "audio/wav" ||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
  ) {
    response.writeHead(404).end("Not found");
    return;
  }
  try {
    const chunks = [];
    let byteLength = 0;
    for await (const chunk of request) {
      byteLength += chunk.length;
      if (byteLength > maxUploadBytes)
        throw new Error("WAV is larger than 100 MB.");
      chunks.push(chunk);
    }
    const wav = Buffer.concat(chunks);
    if (
      wav.length < 44 ||
      wav.toString("ascii", 0, 4) !== "RIFF" ||
      wav.toString("ascii", 8, 12) !== "WAVE"
    ) {
      response.writeHead(400).end("Invalid WAV");
      return;
    }
    await mkdir(path.dirname(wavPath), { recursive: true });
    await writeFile(wavPath, wav);
    response
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify({ saved: "public/generated/backing-track.wav" }));
  } catch (error) {
    response
      .writeHead(500)
      .end(error instanceof Error ? error.message : "Could not save WAV");
  }
});

server.listen(4312, "127.0.0.1");
const studio = spawn(
  "pnpm",
  ["exec", "remotion", "studio", "src/index.jsx", "--force-new"],
  { cwd: projectRoot, stdio: "inherit" },
);
const stop = () => {
  studio.kill("SIGTERM");
  server.close();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
studio.on("exit", (code) => {
  server.close();
  process.exitCode = code ?? 0;
});
