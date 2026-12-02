import { createServer } from "node:http";
import {
  mkdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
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
const currentScorePath = path.join(
  projectRoot,
  "public",
  "generated",
  "current-score.json",
);
const temporaryScorePath = `${currentScorePath}.tmp`;
const maxUploadBytes = 100 * 1024 * 1024;

const server = createServer(async (request, response) => {
  const origin = request.headers.origin || "";
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
  }
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (request.method === "OPTIONS") {
    response.writeHead(204).end();
    return;
  }
  if (request.method === "GET" && request.url === "/current-score") {
    try {
      const score = await readFile(currentScorePath);
      response
        .writeHead(200, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        .end(score);
    } catch (error) {
      if (error.code === "ENOENT") {
        response.writeHead(404).end("No score has been uploaded yet.");
        return;
      }
      response.writeHead(500).end("Could not read the saved score.");
    }
    return;
  }
  if (
    request.method === "POST" &&
    request.url === "/current-score" &&
    request.headers["content-type"]?.startsWith("application/json") &&
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
  ) {
    try {
      const chunks = [];
      let byteLength = 0;
      for await (const chunk of request) {
        byteLength += chunk.length;
        if (byteLength > maxUploadBytes)
          throw new Error("Rendered score data is larger than 100 MB.");
        chunks.push(chunk);
      }
      const score = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (
        !Array.isArray(score.pages) ||
        !Array.isArray(score.measures) ||
        !Array.isArray(score.pageBounds) ||
        !Array.isArray(score.timeline) ||
        !Array.isArray(score.noteEvents)
      ) {
        response.writeHead(400).end("Invalid rendered score data.");
        return;
      }
      try {
        const previousScore = JSON.parse(
          await readFile(currentScorePath, "utf8"),
        );
        if (
          JSON.stringify(previousScore.noteEvents) !==
          JSON.stringify(score.noteEvents)
        ) {
          await unlink(wavPath).catch((error) => {
            if (error.code !== "ENOENT") throw error;
          });
        }
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      await mkdir(path.dirname(currentScorePath), { recursive: true });
      await writeFile(temporaryScorePath, JSON.stringify(score));
      await rename(temporaryScorePath, currentScorePath);
      response.writeHead(200).end("Saved");
    } catch (error) {
      response
        .writeHead(400)
        .end(error instanceof Error ? error.message : "Could not save score");
    }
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
    request.method === "GET" &&
    request.url === "/generated-audio/status"
  ) {
    try {
      await stat(wavPath);
      response
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ available: true }));
    } catch {
      response
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ available: false }));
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

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(
      "Port 4312 is already in use. Stop the other Rubato Studio dev process, then run pnpm dev again.",
    );
    process.exitCode = 1;
    return;
  }
  throw error;
});
let webApp;
const stop = () => {
  webApp?.kill("SIGTERM");
  if (server.listening) server.close();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
server.listen(4312, "127.0.0.1", () => {
  webApp = spawn("pnpm", ["exec", "vite", "--host", "127.0.0.1"], {
    cwd: projectRoot,
    stdio: "inherit",
  });
  webApp.on("exit", (code) => {
    if (server.listening) server.close();
    process.exitCode = code ?? 0;
  });
});
