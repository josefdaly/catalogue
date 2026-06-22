// Recursively scans a catalogue directory (e.g. a mounted read-only volume) and
// returns a manifest of PDFs and images, with full text extracted from PDFs for search.
import { readdir, readFile, stat } from "node:fs/promises";
import { join, extname, basename, relative, sep } from "node:path";

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif"]);
const PDF_EXTS = new Set([".pdf"]);
const MAX_INDEX_CHARS = 250_000; // cap indexed text per PDF to keep the manifest sane
const SKIP_NAMES = new Set(["metadata.json", "thumbs.db", ".ds_store"]);

// In-memory cache so periodic rescans don't re-parse unchanged PDFs. Keyed by abs path.
const textCache = new Map();

// "my-cool_file" -> "My Cool File"
function prettify(name) {
  return name
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

async function extractPdfText(absPath) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const data = new Uint8Array(await readFile(absPath));
  const doc = await getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise;
  let text = "";
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    text += content.items.map((i) => i.str).join(" ") + " ";
    if (text.length > MAX_INDEX_CHARS) break;
  }
  await doc.destroy();
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_INDEX_CHARS);
}

// Walk the tree, returning { abs, rel } for every supported file.
async function walk(dir, base = dir, out = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const abs = join(dir, entry.name);
    if (entry.name.startsWith(".") || SKIP_NAMES.has(entry.name.toLowerCase())) continue;
    if (entry.isDirectory()) {
      await walk(abs, base, out);
    } else if (IMAGE_EXTS.has(extname(entry.name).toLowerCase()) || PDF_EXTS.has(extname(entry.name).toLowerCase())) {
      out.push({ abs, rel: relative(base, abs) });
    }
  }
  return out;
}

export async function scanCatalogue(rootDir, { log = false } = {}) {
  // Optional sidecar: <root>/metadata.json
  //   { "order": ["a/b.pdf"], "items": { "a/b.pdf": { "title": ..., "author": ..., "year": ..., "blurb": ..., "tags": [] } } }
  let meta = { order: [], items: {} };
  try {
    meta = { order: [], items: {}, ...JSON.parse(await readFile(join(rootDir, "metadata.json"), "utf8")) };
  } catch {
    /* no metadata is fine */
  }

  const files = await walk(rootDir);
  const items = [];

  for (const { abs, rel } of files) {
    const relPosix = rel.split(sep).join("/");
    const ext = extname(rel).toLowerCase();
    const isPdf = PDF_EXTS.has(ext);
    const st = await stat(abs);
    const overrides = meta.items?.[relPosix] ?? meta.items?.[basename(rel)] ?? {};

    // The full folder path becomes the section heading (breadcrumb), so an
    // arbitrarily deep tree is reflected faithfully. Root-level files have none.
    const parts = relPosix.split("/");
    const dirParts = parts.slice(0, -1);
    const section = dirParts.map(prettify).join(" / ");
    const depth = dirParts.length;

    let text = "";
    if (isPdf) {
      const hit = textCache.get(abs);
      if (hit && hit.size === st.size && hit.mtimeMs === st.mtimeMs) {
        text = hit.text;
      } else {
        try {
          text = await extractPdfText(abs);
          if (log) console.log(`[scan] indexed ${text.length} chars from ${relPosix}`);
        } catch (err) {
          if (log) console.warn(`[scan] could not extract text from ${relPosix}: ${err.message}`);
        }
        textCache.set(abs, { size: st.size, mtimeMs: st.mtimeMs, text });
      }
    }

    items.push({
      id: relPosix,
      type: isPdf ? "pdf" : "image",
      url: "/catalogue/" + parts.map(encodeURIComponent).join("/"),
      title: overrides.title ?? prettify(basename(rel, ext)),
      section: overrides.section ?? section,
      depth,
      author: overrides.author ?? "",
      year: overrides.year ?? "",
      blurb: overrides.blurb ?? "",
      tags: overrides.tags ?? [],
      text,
      bytes: st.size,
      modified: st.mtime.toISOString(),
    });
  }

  // Order: explicit metadata.order first, then by section, then by title.
  const order = meta.order ?? [];
  items.sort((a, b) => {
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? Infinity : ia) - (ib === -1 ? Infinity : ib);
    if (a.section !== b.section) return a.section.localeCompare(b.section);
    return a.title.localeCompare(b.title);
  });

  if (log) console.log(`[scan] ${items.length} item(s) from ${rootDir}`);
  return { generatedAt: new Date().toISOString(), count: items.length, items };
}
