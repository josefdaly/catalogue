import "./style.css";
import { renderPdfCover } from "./js/pdf.js";
import { openLightbox } from "./js/lightbox.js";

// Manifest is scanned by the server at runtime and fetched here.
let manifest = { count: 0, items: [] };

const state = {
  filter: "all", // all | pdf | image
  query: "",
};

function byline(item) {
  return [item.author, item.year].filter(Boolean).join(", ");
}

function matches(item) {
  if (state.filter !== "all" && item.type !== state.filter) return false;
  if (!state.query) return true;
  const q = state.query.toLowerCase();
  const meta = [item.title, item.author, item.blurb, ...(item.tags || [])].join(" ").toLowerCase();
  return meta.includes(q) || (item.text || "").toLowerCase().includes(q);
}

// Build a "…context around the match…" excerpt from a PDF's body text.
function snippet(text, query, pad = 90) {
  const i = text.toLowerCase().indexOf(query.toLowerCase());
  if (i === -1) return "";
  const start = Math.max(0, i - pad);
  const end = Math.min(text.length, i + query.length + pad);
  const before = text.slice(start, i);
  const hit = text.slice(i, i + query.length);
  const after = text.slice(i + query.length, end);
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  return `${start > 0 ? "…" : ""}${esc(before)}<mark>${esc(hit)}</mark>${esc(after)}${end < text.length ? "…" : ""}`;
}

function makeCard(item, index) {
  const card = document.createElement("button");
  card.className = "card";
  card.style.animationDelay = `${Math.min(index * 40, 400)}ms`;
  card.addEventListener("click", () => openLightbox(item));

  const line = byline(item);
  // If the query matched inside the PDF body (not the visible metadata), show an excerpt.
  let excerpt = "";
  if (state.query && item.type === "pdf" && item.text) {
    const inMeta = [item.title, item.author, item.blurb, ...(item.tags || [])]
      .join(" ").toLowerCase().includes(state.query.toLowerCase());
    if (!inMeta) excerpt = snippet(item.text, state.query);
  }

  card.innerHTML = `
    <div class="card__frame">
      <span class="card__badge">${item.type}</span>
      <img class="card__media card__media--loading" alt="${item.title}" />
    </div>
    <div class="card__meta">
      <h3 class="card__title">${item.title}</h3>
      ${line ? `<p class="card__byline">${line}</p>` : ""}
      ${item.blurb ? `<p class="card__blurb">${item.blurb}</p>` : ""}
      ${excerpt ? `<p class="card__snippet">${excerpt}</p>` : ""}
    </div>`;

  const img = card.querySelector(".card__media");
  if (item.type === "image") {
    img.src = item.url;
    img.addEventListener("load", () => img.classList.remove("card__media--loading"));
  } else {
    renderPdfCover(item.url)
      .then(({ dataUrl }) => {
        img.src = dataUrl;
        img.classList.remove("card__media--loading");
      })
      .catch((err) => {
        console.error(`[catalogue] failed to render cover for ${item.url}`, err);
        img.classList.remove("card__media--loading");
        img.replaceWith(Object.assign(document.createElement("div"), {
          className: "card__media",
          style: "aspect-ratio:3/4;display:grid;place-items:center;color:var(--muted);font-family:var(--serif)",
          textContent: "PDF",
        }));
      });
  }
  return card;
}

function renderGallery() {
  const gallery = document.querySelector(".gallery");
  const items = manifest.items.filter(matches);
  gallery.innerHTML = "";

  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.innerHTML = manifest.items.length === 0
      ? `Nothing catalogued yet. Add files to the catalogue volume and they'll appear here.`
      : `No entries match your search.`;
    gallery.append(empty);
    return;
  }

  // Group by section (top-level folder). Items without a section render first, unlabelled.
  const groups = new Map();
  for (const item of items) {
    const key = item.section || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const hasSections = [...groups.keys()].some((k) => k);

  let index = 0;
  for (const [section, members] of groups) {
    if (hasSections && section) {
      const depth = members[0].depth || 1;
      // Render the folder path as a breadcrumb, with the leaf folder emphasised.
      const crumbs = section
        .split(" / ")
        .map((c, i, a) => (i === a.length - 1 ? `<span>${c}</span>` : `${c} <i>/</i> `))
        .join("");
      const header = document.createElement("div");
      header.className = "section";
      header.dataset.depth = depth;
      header.style.marginLeft = `${Math.min(depth - 1, 4) * 1.5}rem`;
      header.innerHTML = `<h2 class="section__title">${crumbs}</h2><span class="section__count">${members.length}</span>`;
      gallery.append(header);
    }
    const grid = document.createElement("div");
    grid.className = "gallery__grid";
    const depth = members[0].depth || 0;
    if (hasSections && section) grid.style.marginLeft = `${Math.min(depth - 1, 4) * 1.5}rem`;
    members.forEach((item) => grid.append(makeCard(item, index++)));
    gallery.append(grid);
  }
}

function app() {
  const root = document.querySelector("#app");
  const year = new Date().getFullYear();
  root.innerHTML = `
    <header class="masthead">
      <div class="masthead__kicker">
        <span>The Catalogue</span>
        <span>${manifest.count} Entries · MMXXVI</span>
      </div>
      <h1 class="masthead__title">A <em>Daly</em> Collection</h1>
      <p class="masthead__standfirst">
        A curated reading of documents and images — each entry rendered as its own cover,
        set in type and laid out for browsing at leisure.
      </p>
    </header>

    <nav class="controls">
      <div class="controls__filters">
        <button class="chip" data-filter="all" aria-pressed="true">All</button>
        <button class="chip" data-filter="pdf" aria-pressed="false">Documents</button>
        <button class="chip" data-filter="image" aria-pressed="false">Images</button>
      </div>
      <input class="controls__search" type="search" placeholder="Search titles &amp; inside documents…" aria-label="Search" />
    </nav>

    <main class="gallery"></main>

    <footer class="colophon">
      <span>Set in Fraunces &amp; Inter</span>
      <span>© ${year} · The Catalogue</span>
    </footer>`;

  root.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      state.filter = chip.dataset.filter;
      root.querySelectorAll(".chip").forEach((c) =>
        c.setAttribute("aria-pressed", String(c === chip))
      );
      renderGallery();
    });
  });

  const search = root.querySelector(".controls__search");
  let t;
  search.addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      state.query = search.value.trim();
      renderGallery();
    }, 120);
  });

  renderGallery();
}

async function boot() {
  try {
    const res = await fetch("/api/manifest");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    manifest = await res.json();
  } catch (err) {
    console.error("[catalogue] could not load manifest", err);
    document.querySelector("#app").innerHTML =
      `<p class="empty">The catalogue server is unavailable.<br><code>${err.message}</code></p>`;
    return;
  }
  app();
}

boot();
