import { createServer } from "node:http";
import { createReadStream } from "node:fs";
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
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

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
const videoPath = path.join(projectRoot, "out", "rubato-studio.mp4");
const entryPoint = path.join(projectRoot, "src", "index.jsx");
const maxUploadBytes = 100 * 1024 * 1024;
let renderJob = { status: "idle", progress: 0, error: null };
let renderInProgress = false;
let serveUrlPromise;

const renderVideo = async (inputProps) => {
  try {
    serveUrlPromise ||= bundle({ entryPoint });
    const serveUrl = await serveUrlPromise;
    const composition = await selectComposition({
      serveUrl,
      id: "MusicSheetDemo",
      inputProps,
    });
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: videoPath,
      inputProps,
      onProgress: ({ progress }) => {
        renderJob = { ...renderJob, status: "rendering", progress };
      },
    });
    renderJob = { status: "ready", progress: 1, error: null };
  } catch (error) {
    serveUrlPromise = undefined;
    renderJob = {
      status: "error",
      progress: 0,
      error: error instanceof Error ? error.message : "Video render failed.",
    };
  } finally {
    renderInProgress = false;
  }
};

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
    request.url === "/render" &&
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
  ) {
    if (renderInProgress) {
      response.writeHead(409).end("A video render is already running.");
      return;
    }
    try {
      const chunks = [];
      let byteLength = 0;
      for await (const chunk of request) {
        byteLength += chunk.length;
        if (byteLength > maxUploadBytes)
          throw new Error("Render settings are larger than 100 MB.");
        chunks.push(chunk);
      }
      const { inputProps } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (
        !inputProps?.scoreData ||
        !Array.isArray(inputProps.scoreData.timeline) ||
        !inputProps.canvas?.width ||
        !inputProps.canvas?.height
      ) {
        response.writeHead(400).end("Invalid render settings.");
        return;
      }
      renderInProgress = true;
      await mkdir(path.dirname(videoPath), { recursive: true });
      await unlink(videoPath).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
      renderJob = { status: "rendering", progress: 0, error: null };
      void renderVideo(inputProps);
    } catch (error) {
      renderInProgress = false;
      response
        .writeHead(400)
        .end(error instanceof Error ? error.message : "Could not start render.");
      return;
    }
    response.writeHead(202, { "Content-Type": "application/json" })
      .end(JSON.stringify(renderJob));
    return;
  }
  if (request.method === "GET" && request.url === "/render/status") {
    response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" })
      .end(JSON.stringify(renderJob));
    return;
  }
  if (request.method === "GET" && request.url === "/render/video") {
    try {
      const videoStats = await stat(videoPath);
      response.writeHead(200, {
        "Content-Type": "video/mp4",
        "Content-Length": videoStats.size,
        "Cache-Control": "no-store",
      });
      createReadStream(videoPath).pipe(response);
    } catch {
      response.writeHead(404).end("No rendered video is available.");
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
