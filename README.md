# Rubato Studio

Rubato Studio turns MusicXML scores into animated videos. Upload a score, review its details, and open it in the Remotion Player workspace to customize the canvas and preview playback.

## Tech stack

- **React 19** for the upload, score preview, and editing workspace.
- **Remotion 4**, **@remotion/player**, and **@remotion/renderer** for the animated score, browser preview, and Node.js MP4 export.
- **Vite 8** for the workspace development server.
- **Verovio 6** for MusicXML engraving, measure layout, and note timing.
- **smplr 1** and the Web Audio API for live, multitimbral score playback and export WAV generation.
- **Node.js HTTP service** for score and audio handoff, render progress, and MP4 delivery to the chosen save location.
- **pnpm** for package management and project commands.

## Features

- Upload `.musicxml`, `.xml`, and `.mxl` scores.
- Review score title, composer, measure count, duration, page count, and a score preview before opening the workspace.
- Preview an animated playback cursor that follows the score as it advances through systems and pages.
- Play, pause, and seek through the score with browser audio. MusicXML instrument programs are mapped to matching GM soundfont instruments, including violin and cello.
- Customize the video canvas with 16:9, 9:16, and 1:1 aspect ratios; adjust score scale; choose a background preset or custom color; and add text overlays.
- Generate an export WAV for Remotion video renders. Export audio uses the same instrument mapping as browser playback.

## How to run

### Requirements

- Node.js `20.19+`, `22.13+`, or `24+`
- pnpm

### Start the app

Install the dependencies:

```sh
pnpm install
```

Start Rubato Studio:

```sh
pnpm dev
```

This starts the Vite workspace at [http://127.0.0.1:5173](http://127.0.0.1:5173) and automatically starts the local score/audio service on port `4312`. Keep this command running while using the app or rendering a video.

Upload a MusicXML score, continue through the score preview, then choose **Open Player workspace** to edit and play it.

### Render a video

With `pnpm dev` running, open a score in the Player workspace and choose **Render & Save MP4**. The Node.js service renders the current score, canvas, background, overlays, and generated WAV (when available) with Remotion; the save dialog lets you choose the output folder and filename.

### Other commands

Run the linter:

```sh
pnpm lint
```

Bundle the Remotion project:

```sh
pnpm build
```
