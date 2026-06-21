# catalogue

An editorial / magazine-style gallery for browsing a collection of **PDFs and images**.
A small server scans a **read-only volume** at runtime, extracts text from PDFs for
full-text search, and serves an editorial frontend. PDF covers are rendered from each
document's first page in the browser via `pdf.js`. Subfolders become titled sections.

## Architecture

```
            ┌──────────── container ────────────┐
 /data  ──▶ │  server/  Express                  │
 (RO vol)   │   • scans /data (recursive)        │ ──▶  /api/manifest   (JSON)
            │   • extracts PDF text for search   │ ──▶  /catalogue/*    (files, Range)
            │   • serves dist/ frontend          │ ──▶  /              (the gallery)
            └────────────────────────────────────┘
```

- The catalogue content lives **outside the image**, on a volume mounted read-only at `/data`.
- The manifest is built at runtime by scanning that volume — no rebuild needed when content changes.
- Supported files: `.pdf`, `.png`, `.jpg/.jpeg`, `.gif`, `.webp`, `.svg`, `.avif`.
- **Subfolders become sections**: a top-level folder `Family Photos/` renders as a "Family Photos" band.

## Run with Docker

```bash
# Point the volume at your content (edit docker-compose.yml or use -v).
docker compose up --build -d           # → http://localhost:8080
```

`docker-compose.yml` mounts `./data:/data:ro`. Change the host path to wherever your
PDFs/images live. To pick up new files added to the volume, either restart the container,
`POST /api/rescan`, or set `SCAN_INTERVAL_SECONDS` to re-scan on a timer.

Without Compose:

```bash
docker build -t catalogue .
docker run -p 8080:8080 -v /path/to/files:/data:ro catalogue
```

## Local development

```bash
npm install
npm run dev      # server (8080, scanning ./data) + Vite (5180, proxying to it)
                 # → open http://localhost:5180
```

Override the scanned directory: `CATALOGUE_DIR=/some/dir npm run dev`.
Run pieces separately with `npm run dev:server` and `npm run dev:web`.

## Production build (without Docker)

```bash
npm run build                    # frontend → dist/
CATALOGUE_DIR=/path npm start    # server serves dist/ + scans the directory
```

## Optional metadata

Drop a `metadata.json` at the **root of the catalogue volume** to set titles, bylines,
blurbs, sections, and ordering. Keys are the file's path relative to the volume root
(or just the filename). Anything omitted falls back to a prettified filename / folder name.

```json
{
  "order": ["Documents/intro.pdf", "cover.png"],
  "items": {
    "Documents/intro.pdf": {
      "title": "An Introduction",
      "author": "J. Daly",
      "year": 2026,
      "blurb": "One line of editorial copy.",
      "section": "Documents",
      "tags": ["essay"]
    }
  }
}
```

## Environment variables

| Var | Default | Purpose |
|-----|---------|---------|
| `CATALOGUE_DIR` | `/data` (Docker) / `./data` (dev) | Directory to scan and serve |
| `PORT` | `8080` | HTTP port |
| `SCAN_INTERVAL_SECONDS` | `0` | Re-scan the volume every N seconds (`0` = once at startup) |

## API

- `GET /api/manifest` — the current catalogue (`?refresh` forces a re-scan first)
- `POST /api/rescan` — re-scan the volume now
- `GET /api/healthz` — liveness + item count
- `GET /catalogue/<path>` — a catalogue file (read-only, supports Range requests)
