// Serves the catalogue: scans a (read-only) volume for files, exposes the manifest,
// streams the files themselves, and serves the built frontend.
import express from "express";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { scanCatalogue } from "./scan.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const PORT = Number(process.env.PORT) || 8080;
const CATALOGUE_DIR = process.env.CATALOGUE_DIR ? resolve(process.env.CATALOGUE_DIR) : join(ROOT, "data");
const DIST_DIR = join(ROOT, "dist");
const SCAN_INTERVAL = Number(process.env.SCAN_INTERVAL_SECONDS) || 0;

let manifest = { generatedAt: null, count: 0, items: [] };
let scanning = null;
async function rescan() {
  // Collapse concurrent rescans into one in-flight pass.
  if (!scanning) {
    scanning = scanCatalogue(CATALOGUE_DIR, { log: true })
      .then((m) => (manifest = m))
      .catch((err) => console.error("[catalogue] scan failed:", err))
      .finally(() => (scanning = null));
  }
  return scanning;
}

const app = express();

app.get("/api/manifest", async (req, res) => {
  if (req.query.refresh !== undefined) await rescan();
  res.json(manifest);
});

app.post("/api/rescan", async (_req, res) => {
  await rescan();
  res.json({ count: manifest.count, generatedAt: manifest.generatedAt });
});

app.get("/api/healthz", (_req, res) => res.json({ ok: true, count: manifest.count }));

// The catalogue files, streamed read-only straight from the volume (supports Range).
app.use(
  "/catalogue",
  express.static(CATALOGUE_DIR, { index: false, dotfiles: "ignore", fallthrough: false })
);

// The built single-page frontend.
if (existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get("*", (_req, res) => res.sendFile(join(DIST_DIR, "index.html")));
} else {
  console.warn(`[catalogue] no dist/ build found at ${DIST_DIR} — run "npm run build" (API still served).`);
}

await rescan();
if (SCAN_INTERVAL > 0) {
  setInterval(rescan, SCAN_INTERVAL * 1000);
  console.log(`[catalogue] rescanning every ${SCAN_INTERVAL}s`);
}

app.listen(PORT, () => {
  console.log(`[catalogue] serving ${CATALOGUE_DIR} (${manifest.count} items) on http://localhost:${PORT}`);
});
