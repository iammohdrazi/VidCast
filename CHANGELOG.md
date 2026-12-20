# Changelog

All notable changes to VidCast are documented in this file.

## [1.0.0] - 2026-12-20

### Added
- Complete Electron + React + TypeScript (strict) + Vite desktop studio shell.
- Zustand state store with full undo/redo history and auto-save recovery.
- PixiJS-backed stage preview supporting 16:9, 9:16, and 1:1 aspect ratios, drag/scale/flip, and live playback.
- 5 fully layered SVG characters (`doctor`, `engineer`, `lawyer`, `construction_worker`, `teacher`) with 3 outfit color variants each, pivot manifests, and 13 additional professions structured as data.
- 25+ flat-vector SVG element assets across nature, city, vehicles, indoor, workplaces, shapes, icons, and speech/thought bubbles.
- 13 static backgrounds and 5 animated multi-layer parallax background sets (`scrolling_city`, `passing_forest`, `rainy_street`, `snowy_park`, `day_night_hill`).
- JSON keyframe animation definitions for all 26 character animations (including 3 dance styles and 4 work styles), 15 element animations, and 6 segment transitions with smooth crossfade blending.
- Deterministic Walk/Background Parallax Sync engine derived from stride length × cycles per second.
- Multi-segment timeline with drag reorder, copy/paste between segments, transition markers, zoom, and snap-to-grid.
- Audio track management, pluggable Text-to-Speech (TTS) service interface, and animated text/speech bubble layers.
- Deterministic frame-by-frame MP4 export pipeline via `ffmpeg-static` (720p/1080p/4K at 24/30/60 fps) with progress and cancel support.
- Asset manifest generator, JSON schema validator, and custom Windows `.ico`/`.png` icon generator scripts.
- Vitest unit test suite covering easing, animation blending, parallax sync math, timeline sequencing, and project serialization.
- Comprehensive architecture, art style, asset, animation, roadmap, and AI image-generation prompt documentation.
