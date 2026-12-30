# Farterrogator

Client-side web interface for Danbooru image tagging and artist style matching via a `localtagger` backend.

## Features

- Multi-model Danbooru tagging discovered dynamically from `GET /models` (WD, Animetimm dbv4, PixAI, Camie v2, OppaiOracle)
- Kaloscope 3.0 artist similarity matching (`POST /kaloscope/infer`) with Safebooru/Danbooru post counts and previews
- Per-category confidence thresholds, whitelist/blacklist filtering, Booru upload formatting, and NAI Ready PNG metadata embedding
- Single-image and batch processing (image upload, drag and drop, clipboard paste, ZIP/TAR archives)
- 12 UI languages and light/system/dark theme support

## Local Development

### Prerequisites

- Node.js (`>=22.16.0`, see `.nvmrc`)
- `pnpm`
- A running `localtagger` backend on `http://localhost:8000` (or point the API URL in the UI to a remote instance)

### Commands

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

### Verification

```bash
pnpm typecheck
pnpm check-locales
pnpm build
```

## License

MIT
