// Full-screen viewer for a single catalogue item (image or styled PDF reader).
import { mountPdfViewer } from "./pdfviewer.js";

let el;
let viewer = null; // active PDF viewer controller

function ensureEl() {
  if (el) return el;
  el = document.createElement("div");
  el.className = "lightbox";
  el.hidden = true;
  el.innerHTML = `
    <div class="lightbox__bar">
      <h2 class="lightbox__title"></h2>
      <div class="lightbox__pager" hidden>
        <button class="lightbox__icon" data-zoom-out aria-label="Zoom out">−</button>
        <span class="lightbox__page" data-page>—</span>
        <button class="lightbox__icon" data-zoom-in aria-label="Zoom in">+</button>
      </div>
      <div class="lightbox__actions">
        <a class="lightbox__btn" data-download download>Download</a>
        <a class="lightbox__btn" data-open target="_blank" rel="noopener">Open</a>
        <button class="lightbox__btn" data-close>Close ✕</button>
      </div>
    </div>
    <div class="lightbox__stage"></div>`;
  document.body.append(el);

  el.querySelector("[data-close]").addEventListener("click", closeLightbox);
  el.querySelector("[data-zoom-in]").addEventListener("click", () => viewer?.zoomIn());
  el.querySelector("[data-zoom-out]").addEventListener("click", () => viewer?.zoomOut());
  document.addEventListener("keydown", (e) => {
    if (el.hidden) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "+" || e.key === "=") viewer?.zoomIn();
    if (e.key === "-") viewer?.zoomOut();
  });
  return el;
}

function teardownViewer() {
  viewer?.destroy();
  viewer = null;
}

export function openLightbox(item) {
  const node = ensureEl();
  node.querySelector(".lightbox__title").textContent = item.title;
  node.querySelector("[data-download]").href = item.url;
  node.querySelector("[data-open]").href = item.url;

  const stage = node.querySelector(".lightbox__stage");
  const pager = node.querySelector(".lightbox__pager");
  const pageLabel = node.querySelector("[data-page]");
  teardownViewer();
  stage.innerHTML = "";
  stage.classList.toggle("lightbox__stage--pdf", item.type === "pdf");
  pager.hidden = item.type !== "pdf";

  node.hidden = false;
  document.body.style.overflow = "hidden";

  if (item.type === "pdf") {
    stage.innerHTML = `<div class="lightbox__loading">Rendering…</div>`;
    mountPdfViewer(stage, item.url, {
      onState: ({ page, pages, canZoomIn, canZoomOut }) => {
        pageLabel.textContent = `${page} / ${pages}`;
        node.querySelector("[data-zoom-in]").disabled = !canZoomIn;
        node.querySelector("[data-zoom-out]").disabled = !canZoomOut;
      },
    })
      .then((controller) => {
        viewer = controller;
        stage.querySelector(".lightbox__loading")?.remove();
      })
      .catch((err) => {
        console.error("[catalogue] PDF render failed, falling back to iframe", err);
        stage.innerHTML = "";
        const frame = document.createElement("iframe");
        frame.src = item.url;
        frame.title = item.title;
        stage.append(frame);
      });
  } else {
    const img = document.createElement("img");
    img.src = item.url;
    img.alt = item.title;
    stage.append(img);
  }
}

export function closeLightbox() {
  if (!el) return;
  teardownViewer();
  el.hidden = true;
  el.querySelector(".lightbox__stage").innerHTML = "";
  document.body.style.overflow = "";
}
