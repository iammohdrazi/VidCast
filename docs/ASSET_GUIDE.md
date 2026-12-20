# VidCast Asset Guide

## Manifest Validation

Before building or releasing, run:

```powershell
npm run validate-assets
```

## Adding a Character

1. Create `assets/characters/<id>/`.
2. Add 18 transparent SVG parts in `parts/` matching the `512×768` viewBox with feet on `y=740`.
3. Add `full.svg`, at least 3 color variants in `variants/`, and `preview.png`.
4. Update the entry in `assets/characters/manifest.json` from `"status": "planned"` to `"status": "ready"`, populating `parts` pivots and `variants`.

## Adding Elements

Drop the flat-vector SVG into `assets/elements/<category>/<id>.svg` and add its entry to `assets/elements/manifest.json` with `defaultLayer`, `movesWithGround`, `isVehicle`, and `size`.

## Adding Parallax Backgrounds

Create `assets/backgrounds/animated/<id>/` with 5 horizontally seamless `1280×720` SVGs:
- `sky.svg` (`scrollRatio: 0.05–0.1`)
- `far.svg` (`scrollRatio: 0.2–0.3`)
- `mid.svg` (`scrollRatio: 0.45–0.6`)
- `near.svg` (`scrollRatio: 0.75–0.9`)
- `ground.svg` (`scrollRatio: 1.0`)
- `preview.svg` (combined thumbnail)

Register the set in `assets/backgrounds/manifest.json` with `"type": "animated"`.
