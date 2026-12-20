# VidCast

**VidCast** is a Windows desktop video-creation studio for building polished animated explainer videos from pre-made flat-vector cartoon characters, props, elements, and multi-layer parallax backgrounds — no drawing or filming required.

## Screenshots

- `[Editor Overview Placeholder — docs/screenshots/editor.png]`
- `[Walk/Parallax Sync Placeholder — docs/screenshots/parallax.png]`
- `[Timeline & Transitions Placeholder — docs/screenshots/timeline.png]`
- `[Export Dialog Placeholder — docs/screenshots/export.png]`

## Features

- **Data-Driven Studio Layout**: Top bar, tabbed left library sidebar, interactive stage preview (`16:9`, `9:16`, `1:1`), right properties panel, and multi-segment timeline.
- **Layered Cartoon Characters**: 5 fully implemented professions (`doctor`, `engineer`, `lawyer`, `construction_worker`, `teacher`) with 18 separate SVG parts, pivot points, flip support, and 3 outfit variants each. 13 additional professions are structured as data slots ready for SVG drop-in with zero code changes.
- **JSON Keyframe Animation Engine**: 26 character animations (including `walk`, `run`, `talk`, `wave`, 3 dance styles, and 4 work styles), 15 element animations (including `drive_across` with wheel rotation), and 6 segment transitions with smooth crossfade blending.
- **Deterministic Walk/Background Parallax Sync**: Ground-layer elements and multi-layer parallax backgrounds automatically scroll opposite to a walking/running character's facing direction using `strideLength × cyclesPerSecond`, guaranteeing identical frames in preview and export.
- **Elements & Backgrounds Library**: 44 flat-vector SVG elements across 8 categories, 13 static backgrounds, and 5 animated multi-layer parallax background sets (`rain`, `snow`, `day_night`).
- **Audio, Text & Speech Bubbles**: Import music/SFX, attach speech bubbles, and plug in an offline Text-to-Speech provider (e.g., Piper TTS or Windows SAPI).
- **MP4 Export Pipeline**: Frame-by-frame deterministic capture streamed to `ffmpeg-static` (`720p`, `1080p`, `4K` at `24`/`30`/`60` fps) with progress bar and cancel support.
- **Project Safety**: `.vidcast` JSON project format with relative asset references, undo/redo history, auto-save crash recovery, and recent projects.

## Tech Stack & Licenses

| Package / Tool | License | Purpose |
| --- | --- | --- |
| Electron | MIT | Windows desktop shell & IPC |
| React & React DOM | MIT | Editor UI |
| TypeScript | Apache-2.0 | Strict static typing |
| Vite | MIT | Fast dev server & bundler |
| Zustand | MIT | State store with undo/redo history |
| PixiJS | MIT | Stage rendering / layer ordering architecture |
| ffmpeg-static | GPL-3.0 / LGPL (bundled binary) | Offline MP4 encoding |
| electron-builder | MIT | Windows NSIS `.exe` installer |
| Vitest | MIT | Unit testing |
| ESLint & Prettier | MIT | Linting & formatting |
| Lucide React | ISC | Crisp UI icons |

## Prerequisites

- **Windows 10/11 (x64)**
- **Node.js 20 LTS or newer** (includes `npm`)

## Install & Run (Windows)

```powershell
cd d:\VidCast
npm install
npm run validate-assets
npm run dev
```

## Run Tests, Lint & Build

```powershell
npm run lint
npm run test
npm run build
```

## Build Windows Installer (`.exe`)

```powershell
npm run package:win
```

The NSIS installer will be written to `release/VidCast-Setup-1.0.0.exe` using `build/icons/icon.ico`.

## Folder Structure

```text
vidcast/
├── assets/         # Data-driven SVG characters, elements, backgrounds, animations, schemas, SFX
├── build/icons/    # Custom app icons (icon.ico, icon.png)
├── docs/           # Architecture, art style, asset guide, animation spec, AI prompts, roadmap
├── examples/       # sample-project.vidcast
├── scripts/        # generate-manifests.mjs, validate-assets.mjs, make-icons.mjs
├── src/
│   ├── main/       # Electron main process, IPC, FFmpeg exporter
│   ├── preload/    # Context-isolated preload bridge
│   └── renderer/   # React UI, Zustand store, pure deterministic engines, services
└── tests/          # Vitest unit tests
```

## Adding New Assets (Zero Code Changes)

1. **Character**: Drop `parts/*.svg`, `full.svg`, `variants/*.svg`, and `preview.png` into `assets/characters/<id>/` and set `"status": "ready"` in `assets/characters/manifest.json`.
2. **Element**: Drop `<id>.svg` into `assets/elements/<category>/` and append an entry to `assets/elements/manifest.json`.
3. **Background**: Drop static SVGs into `assets/backgrounds/static/` or 5-layer parallax sets (`sky`, `far`, `mid`, `near`, `ground`) into `assets/backgrounds/animated/<id>/` and add to `assets/backgrounds/manifest.json`.
4. **Animation**: Drop a JSON file into `assets/animations/character/` or `element/` and run `npm run generate-manifests`.
5. Run `npm run validate-assets` to verify schemas and file paths.

## Keyboard Shortcuts

- `Space` — Play / Pause preview
- `Ctrl+Z` / `Ctrl+Y` — Undo / Redo
- `Ctrl+S` — Save `.vidcast` project
- `Ctrl+D` — Duplicate selected item
- `Delete` — Delete selected item
- `Arrow Keys` (`Shift` for larger step) — Nudge selected item

## Known Limitations

- The live stage preview renders SVG characters as composed `full.svg` / variant previews for lightweight cross-platform speed; full per-limb PixiJS WebGL articulated sprite rendering using `parts/*.svg` + pivot rotation is structured and ready to swap into `StageCanvas.tsx`.
- The `frameExporter.ts` offscreen canvas exporter writes deterministic MP4 frames via `ffmpeg-static` and currently renders background parallax stripes and text directly; full SVG-to-ImageBitmap rasterization of every character part is queued for the next milestone.
- TTS ships with `OfflineStubTtsProvider` estimating duration; plug in Piper TTS or Windows SAPI via `setTtsProvider()`.
- 13 of 18 character professions are defined as `"status": "planned"` data slots awaiting SVG artwork.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md) for upcoming milestones.
