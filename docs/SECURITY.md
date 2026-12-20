# Security Policy & Architecture

## Threat Model & Controls
- **Allow-listed hosts only (`ALLOWED_HOSTS`)**: `api.github.com`, `cdn.jsdelivr.net`, and `raw.githubusercontent.com` over **HTTPS** exclusively.
- **Allow-listed extensions**: `.svg`, `.png`, `.json`, `.wav`, `.mp3`, `.woff2`, `.ttf`.
- **Max file size**: 20 MB per downloaded asset.
- **SHA-256 verification**: Every downloaded file is hashed and compared against `manifest.json` / `catalog/*.json`; mismatches are deleted and ignored.
- **Path traversal rejection**: Manifest paths containing `..`, backslashes, leading slashes, or Windows drive letters are rejected.
- **Electron hardening**: `contextIsolation: true`, `nodeIntegration: false`, typed preload bridge (`window.vidcastAPI`), and strict Content-Security-Policy.
- **No bundled secrets**: Zero tokens, API keys, or `.env` files are stored in either repository.
- **Rate limiting**: Max 2 concurrent downloads and max 30 item downloads per 10-minute sliding window.

## Honest Note About Public Content
Because `VidCast-assets` is a public GitHub repository, anyone can view or copy the public asset files. Licensing terms in `VidCast-assets/LICENSE` govern permitted usage (free inside videos made with VidCast, including commercial videos; no standalone redistribution).
