# VidCast Architecture

## High-Level Design

VidCast separates **data**, **pure deterministic engines**, **UI state**, and **native Electron services**:

1. **Data-Driven Assets (`assets/`)**
   - Every character, element, background, animation, and transition is registered in JSON manifests validated against JSON Schemas (`assets/schemas/`).
   - No asset IDs are hardcoded in React components.

2. **Pure Deterministic Engines (`src/renderer/engine/`)**
   - `animation/easing.ts`: Pure easing functions mapping `[0, 1] -> number`.
   - `animation/sampler.ts`: Keyframe interpolation, looping, crossfade blending (`blendPoses`), and element animation sampling.
   - `parallax/syncMath.ts`: Fixed-timestep integration deriving ground scroll velocity from `strideLength × cyclesPerSecond × speed × scale` opposite to character facing.
   - `timeline/sequencer.ts`: Contiguous segment slices, transition window detection, grid snapping, and timecode formatting.
   - `renderer/stageRenderer.ts`: Layer z-order computation (`background`, `midground`, `ground`, `foreground`) and transition style helpers.
   - `export/frameExporter.ts`: Advances virtual time by `frame / fps` and streams PNG buffers over IPC to `ffmpeg-static`.

3. **State Store (`src/renderer/store/useEditorStore.ts`)**
   - Single Zustand store with immutable undo/redo history stack (`MAX_HISTORY = 50`), clipboard for cross-segment copy/paste, favorites, and auto-save dirty tracking.

4. **Electron Main & Preload (`src/main/`, `src/preload/`)**
   - Context-isolated `window.vidcastAPI` bridge for safe local asset reading, `.vidcast` open/save dialogs, crash recovery snapshots, audio file picker, and FFmpeg MP4 encoding.
