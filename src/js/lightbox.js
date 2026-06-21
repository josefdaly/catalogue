// Full-screen viewer for a single catalogue item (image or PDF).
let el;

function ensureEl() {
  if (el) return el;
  el = document.createElement("div");
  el.className = "lightbox";
  el.hidden = true;
  el.innerHTML = `
    <div class="lightbox__bar">
      <h2 class="lightbox__title"></h2>
      <div class="lightbox__actions">
        <a class="lightbox__btn" data-download download>Download</a>
        <a class="lightbox__btn" data-open target="_blank" rel="noopener">Open</a>
        <button class="lightbox__btn" data-close>Close ✕</button>
      </div>
    </div>
    <div class="lightbox__stage"></div>`;
  document.body.append(el);

  el.querySelector("[data-close]").addEventListener("click", closeLightbox);
  el.addEventListener("click", (e) => {
    if (e.target === el) closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !el.hidden) closeLightbox();
  });
  return el;
}

export function openLightbox(item) {
  const node = ensureEl();
  node.querySelector(".lightbox__title").textContent = item.title;
  node.querySelector("[data-download]").href = item.url;
  node.querySelector("[data-open]").href = item.url;

  const stage = node.querySelector(".lightbox__stage");
  stage.innerHTML = "";
  if (item.type === "pdf") {
    const frame = document.createElement("iframe");
    frame.src = item.url;
    frame.title = item.title;
    stage.append(frame);
  } else {
    const img = document.createElement("img");
    img.src = item.url;
    img.alt = item.title;
    stage.append(img);
  }

  node.hidden = false;
  document.body.style.overflow = "hidden";
}

export function closeLightbox() {
  if (!el) return;
  el.hidden = true;
  el.querySelector(".lightbox__stage").innerHTML = "";
  document.body.style.overflow = "";
}
