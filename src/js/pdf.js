// Renders the first page of a PDF to a data URL for use as a cover image.
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const cache = new Map();

export async function renderPdfCover(url, { maxWidth = 800 } = {}) {
  if (cache.has(url)) return cache.get(url);

  const promise = (async () => {
    const doc = await pdfjsLib.getDocument(url).promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(2, maxWidth / base.width);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");

    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    doc.destroy();
    return { dataUrl, width: canvas.width, height: canvas.height };
  })();

  cache.set(url, promise);
  return promise;
}
