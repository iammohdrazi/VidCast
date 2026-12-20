# Release Process

VidCast uses **manual-only** GitHub Actions release workflows (`workflow_dispatch`). No automatic builds run on push.

## Releasing a New App Version (`VidCast`)
1. Open the **Actions** tab on GitHub.
2. Select **Release Windows Installer**.
3. Click **Run workflow**.
4. Choose `bump` (`patch`, `minor`, or `major`), optional `release_notes`, and `prerelease`.
5. The workflow runs `npm ci`, `lint`, `test`, bumps `package.json`, builds `VidCast-Setup-X.Y.Z.exe` with `electron-builder --win --publish never`, commits and tags `vX.Y.Z`, and creates a GitHub Release with the installer, `.blockmap`, and `latest.yml`.

## Publishing New Assets (`VidCast-assets`)
1. Edit `ASSET_PLAN.md` and run the repeatable loop (`npm run status`, `npm run generate`, `npm run validate`, `npm run index`).
2. Run **Publish Asset Release** manually from the **Actions** tab (or `npm run publish`), choosing `patch`/`minor`/`major`.
3. The app resolves the latest GitHub Release tag and fetches files via jsDelivr CDN (with `raw.githubusercontent.com` fallback).
