const MIN_W = 190;
const MIN_H = 150;
const ROOMY_H = 200;
const FINE = 2;
const SMALL = 1.5;

const canvas = document.getElementById("stage");
export const g = canvas.getContext("2d", { alpha: false });
export const view = { w: 0, h: 0, css: 1, top: 0, beside: 0 };
canvas.addEventListener("contextrestored", () => { g.imageSmoothingEnabled = false; });

let wide = 0;
let high = 0;

export function resize(fits, beside) {
  const ratio = window.devicePixelRatio || 1;
  const { top, bottom } = wb.insets;
  const dw = Math.round(window.innerWidth * ratio);
  const dh = Math.round((window.innerHeight - top - bottom) * ratio);
  if (dw < 1 || dh < 1) return;
  const roomy = Math.max(Math.round(FINE * ratio), Math.floor(dh / ROOMY_H));
  let k = Math.max(1, Math.min(roomy, Math.floor(Math.min(dw / MIN_W, dh / MIN_H))));
  while (k > 1 && !fits(Math.floor(dw / k), Math.floor(dh / k))) k--;
  const cramped = top + bottom > 0 && window.innerWidth > window.innerHeight && k < SMALL * ratio;
  const side = cramped ? beside(dw, dh, k, roomy) : null;
  if (side) k = side.k;
  const w = Math.ceil(dw / k);
  const h = Math.ceil(dh / k);
  if (w !== wide || h !== high) {
    wide = canvas.width = w;
    high = canvas.height = h;
    g.imageSmoothingEnabled = false;
  }
  view.w = Math.floor(dw / k);
  view.h = Math.floor(dh / k);
  view.css = k / ratio;
  view.top = top;
  view.beside = side ? side.zoom : 0;
  canvas.style.top = `${top}px`;
  canvas.style.width = `${w * view.css}px`;
  canvas.style.height = `${h * view.css}px`;
}

function spot(e) {
  const box = canvas.getBoundingClientRect();
  return { x: Math.floor((e.clientX - box.left) / view.css), y: Math.floor((e.clientY - box.top) / view.css) };
}

export function onPointer(tap, hover) {
  canvas.addEventListener("click", (e) => tap(spot(e)));
  canvas.addEventListener("pointermove", (e) => {
    canvas.style.cursor = hover(e.pointerType === "mouse" ? spot(e) : null) ? "pointer" : "";
  });
  canvas.addEventListener("pointerleave", () => hover(null));
}

export const inside = (p, r) => !!p && !!r && p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;
