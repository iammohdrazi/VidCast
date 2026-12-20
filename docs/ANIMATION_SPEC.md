# VidCast Animation Specification

## Character Animation JSON (`assets/animations/character/*.json`)

```json
{
  "id": "walk",
  "name": "Walk",
  "category": "locomotion",
  "duration": 1.0,
  "loop": true,
  "easing": "linear",
  "locomotion": {
    "strideLength": 140,
    "cyclesPerSecond": 1.0
  },
  "keyframes": [
    {
      "time": 0.0,
      "parts": {
        "upperLegL": { "rotation": 28 },
        "upperLegR": { "rotation": -28 }
      }
    }
  ]
}
```

- `time` is normalized `[0, 1]`.
- Optional `locomotion` enables automatic **Walk/Background Parallax Sync**.
- Named parts match keys in `assets/characters/manifest.json`: `head`, `mouth`, `torso`, `upperArmL`, `lowerArmL`, `handL`, `upperArmR`, `lowerArmR`, `handR`, `upperLegL`, `lowerLegL`, `footL`, `upperLegR`, `lowerLegR`, `footR`, `hair`, `hat`, `prop`.
- Consecutive animation assignments on the same character blend smoothly using `crossfadeDuration`.

## Element Animation JSON (`assets/animations/element/*.json`)

Supports `opacity`, `scale`, `offsetX`, `offsetY`, `rotation`, and `wheelRotation` (for vehicles with `wheelSpin: true`).

## Segment Transitions (`assets/animations/transitions/*.json`)

Supported effects: `fade`, `cross_dissolve`, `slide`, `wipe`, `push`, `zoom`.
