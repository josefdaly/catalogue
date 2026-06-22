// A styled, continuous-scroll PDF reader rendered with pdf.js.
// Pages are laid out as paper sheets and rendered lazily at device resolution.
import pdfjsLib from "./pdfjs.js";

const ZOOM_LEVELS = [0.75, 0.9, 1, 1.15, 1.35, 1.6, 2];

// Returned when the viewer is torn down before it finished mounting.
const makeNoop = () => ({ zoomIn() {}, zoomOut() {}, destroy() {} });

export async function mountPdfViewer(stage, url, { onState } = {}) {
  const doc = await pdfjsLib.getDocument(url).promise;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  let zoomIndex = ZOOM_LEVELS.indexOf(1);
  let current = 1;
  let destroyed = false;
  const renderTasks = new Map(); // pageNum -> RenderTask (so we can cancel)

  const scroller = document.createElement("div");
  scroller.className = "pdfdoc";
  stage.append(scroller);

  function applyWidth() {
    scroller.style.setProperty("--page-width", `${Math.round(targetWidth())}px`);
  }
  applyWidth();

  // Pre-measure every page so placeholders hold the right aspect ratio
  // (stable scrollbar) before the heavier canvas render happens.
  const pageEls = [];
  const sizes = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    sizes[n] = { w: vp.width, h: vp.height };
    page.cleanup();

    const el = document.createElement("div");
    el.className = "pdfpage";
    el.dataset.page = n;
    el.style.aspectRatio = `${vp.width} / ${vp.height}`;
    scroller.append(el);
    pageEls[n] = el;
    if (destroyed) return makeNoop(); // bail if closed mid-load
  }

  function targetWidth() {
    const avail = Math.max(280, stage.clientWidth - 64);
    return Math.min(avail, 1100) * ZOOM_LEVELS[zoomIndex];
  }

  async function renderPage(n) {
    const el = pageEls[n];
    if (!el || el.dataset.rendered === String(zoomIndex) || renderTasks.has(n)) return;

    const page = await doc.getPage(n);
    const scale = targetWidth() / sizes[n].w;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.className = "pdfpage__canvas";
    canvas.width = Math.ceil(viewport.width * dpr);
    canvas.height = Math.ceil(viewport.height * dpr);
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.scale(dpr, dpr);

    const task = page.render({ canvasContext: ctx, viewport });
    renderTasks.set(n, task);
    try {
      await task.promise;
      if (destroyed) return;
      el.replaceChildren(canvas);
      el.dataset.rendered = String(zoomIndex);
    } catch {
      /* render cancelled (zoom/close) — ignore */
    } finally {
      renderTasks.delete(n);
      page.cleanup();
    }
  }

  // Render pages as they approach the viewport.
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) renderPage(Number(e.target.dataset.page));
      }
    },
    { root: stage, rootMargin: "200% 0px" }
  );
  pageEls.forEach((el) => el && io.observe(el));

  // Track which page is centered in the stage for the page indicator.
  const tracker = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          current = Number(e.target.dataset.page);
          emit();
        }
      }
    },
    { root: stage, threshold: 0.5 }
  );
  pageEls.forEach((el) => el && tracker.observe(el));

  function emit() {
    onState?.({
      page: current,
      pages: doc.numPages,
      zoom: ZOOM_LEVELS[zoomIndex],
      canZoomIn: zoomIndex < ZOOM_LEVELS.length - 1,
      canZoomOut: zoomIndex > 0,
    });
  }

  function reflow() {
    applyWidth();
    // Re-render currently-rendered pages at the new size; others stay lazy.
    pageEls.forEach((el, n) => {
      if (el && el.dataset.rendered !== undefined) {
        delete el.dataset.rendered;
        renderPage(n);
      }
    });
  }

  let resizeTimer;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(reflow, 150);
  };
  window.addEventListener("resize", onResize);

  const controller = {
    zoomIn() {
      if (zoomIndex < ZOOM_LEVELS.length - 1) { zoomIndex++; reflow(); emit(); }
    },
    zoomOut() {
      if (zoomIndex > 0) { zoomIndex--; reflow(); emit(); }
    },
    destroy() {
      destroyed = true;
      window.removeEventListener("resize", onResize);
      io.disconnect();
      tracker.disconnect();
      renderTasks.forEach((t) => t.cancel());
      renderTasks.clear();
      doc.destroy();
      scroller.remove();
    },
  };

  emit();
  return controller;
}
