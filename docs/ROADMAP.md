# VidCast Roadmap

## v1.0 (Current)
- Electron + React + TypeScript + Vite desktop shell
- 5 layered SVG characters (+13 data slots), 44 elements, 13 static + 5 animated parallax backgrounds
- 26 character animations, 15 element animations, 6 transitions
- Deterministic walk/background parallax sync engine
- Undo/redo store, `.vidcast` project IO, auto-save recovery, FFmpeg MP4 export
- Unit test suite & asset validator

## v1.1 (Next)
- Full per-limb PixiJS WebGL articulated character rig renderer driven by `parts/*.svg` pivots
- Full SVG-to-ImageBitmap rasterization inside `frameExporter.ts` so exported MP4s match live stage 1:1
- Direct drag handles for start/duration resizing on timeline bars

## v1.2
- Built-in offline Piper TTS integration with automatic lip-sync `talk` mouth cycles
- Artwork for the remaining 13 planned character professions
- Audio waveform preview & multi-track mixing during MP4 export
