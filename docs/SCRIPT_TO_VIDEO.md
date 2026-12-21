# Script to Video Guide

VidCast's **Script to Video** feature converts a pasted script or short story (English, Hindi, or Hinglish) into a multi-scene editable `.vidcast` project.

## How It Works (Plan → Compile)
1. **Sanitize & Safety Check**: Strips control characters, neutralizes prompt-injection text inside the script, caps length at 5,000 words, and keeps output family-friendly cartoon style.
2. **Catalog Retrieval**: `CatalogSearchIndex` scores the entire catalog using keyword + English/Hindi/Hinglish synonym expansion and builds a compact shortlist (~15 items per type).
3. **Scene Planning**: An AI provider (or the built-in offline rule-based planner) outputs a structured JSON **ScenePlan** referencing only catalog IDs.
4. **Validation & ID Repair**: `validateAndRepairScenePlan` verifies the JSON structure, repairs any unknown IDs to the nearest catalog match, and records substitutions in `GapsLog`.
5. **Deterministic Compilation**: `compileScenePlanToProject` builds segments, spaces multiple characters cleanly on the ground line, syncs walking with parallax scroll, adds captions/SFX/transitions, and opens directly in the editor.

## Provider Priority & Free Keys
Default order: **Groq → Gemini → Cerebras → OpenRouter (`:free`) → Ollama (local) → Offline Planner**.

- **Groq (Recommended — very fast free tier)**: Create a key at https://console.groq.com/keys
- **Google Gemini (AI Studio free tier)**: Create a key at https://aistudio.google.com/app/apikey
- **Cerebras (free tier)**: Create a key at https://cloud.cerebras.ai/
- **OpenRouter (`:free` models only)**: Create a key at https://openrouter.ai/keys
- **Ollama (local, optional)**: Install Ollama locally; slower on most PCs, 100% private.
- **Offline Rule-Based Planner**: Built-in fallback; always succeeds with zero network access.

> **Note**: Free-tier limits and available models change frequently. Always check your provider dashboard for current quotas. Models are discovered dynamically rather than hard-coded.

## Privacy
- API keys are never bundled in the app or repo.
- Cloud AI requests are blocked completely when **Private Mode** is enabled.
- Your script is only sent to the provider you select. Use **Ollama** or the **Offline Planner** for private scripts.

## Gaps Log & Wishlist Feedback
Whenever a script requests a concept not yet in the catalog (e.g., `ditch` or `excavator`), VidCast uses the closest substitute, marks the scene with **"Used substitute"**, and lets you copy ready-to-paste Markdown lines for `VidCast-assets/ASSET_PLAN.md` under **Wishlist**.
