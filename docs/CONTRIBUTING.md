# Contributing to VidCast

## Local Development
```powershell
npm ci
npm run verify-logo
npm run validate-assets
npm test
npm run lint
npm run dev
```

## Guidelines
- Keep TypeScript strict (`noImplicitAny`, `noUncheckedIndexedAccess`).
- Never commit secrets, tokens, or `.env` files.
- Keep `src/renderer/engine/` pure and deterministic so live preview and MP4 export match.
- Add unit tests in `tests/` for new engine or security utilities.
- Submit changes via pull request against `main`.
