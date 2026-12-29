import { C } from "./palette.js";

const TONES = {
  half: ["#.", ".#"],
  quarter: ["#...", "....", "..#.", "...."],
  sparse: ["#.......", "........", "........", "........", "....#...", "........", "........", "........"],
  lattice: ["#...#.", ".#.#..", "..#...", ".#.#..", "#...#.", "......"],
};

const tones = new Map();
let spare = null;

export function sheet(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, w);
  canvas.height = Math.max(1, h);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  return [canvas, g];
}

export function rect(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

export function tone(g, x, y, w, h, color, kind = "half", pinned = false) {
  const key = `${kind}${color}`;
  let pattern = tones.get(key);
  if (!pattern) {
    const rows = TONES[kind];
    const [tile, t] = sheet(rows[0].length, rows.length);
    t.fillStyle = color;
    rows.forEach((row, ty) => [...row].forEach((c, tx) => c === "#" && t.fillRect(tx, ty, 1, 1)));
    pattern = g.createPattern(tile, "repeat");
    tones.set(key, pattern);
  }
  g.fillStyle = pattern;
  if (!pinned) return g.fillRect(x, y, w, h);
  g.translate(x, y);
  g.fillRect(0, 0, w, h);
  g.translate(-x, -y);
}

export function box(g, x, y, w, h, fill, { edge = C.ink, lip = 0, shade = C.ink } = {}) {
  g.fillStyle = edge;
  g.fillRect(x + 1, y, w - 2, h);
  g.fillRect(x, y + 1, w, h - 2);
  g.fillStyle = fill;
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
  if (!lip) return;
  g.fillStyle = shade;
  g.fillRect(x + 1, y + h - 1 - lip, w - 2, lip);
}

export function teeth(g, x, y, w, color, up) {
  g.fillStyle = color;
  for (let tx = x - (x % 4); tx < x + w; tx += 4) {
    g.fillRect(tx, up ? y + 1 : y, 3, 1);
    g.fillRect(tx + 1, up ? y : y + 1, 1, 1);
  }
}

export function fringe(g, x, y, h, color) {
  g.fillStyle = color;
  for (let ty = y - (y % 4); ty < y + h; ty += 4) {
    g.fillRect(x, ty, 1, 3);
    g.fillRect(x + 1, ty + 1, 1, 1);
  }
}

export function corners(g, x, y, w, h, color, arm = 4) {
  g.fillStyle = color;
  for (const [cx, sx] of [[x, 1], [x + w - 1, -1]]) {
    for (const [cy, sy] of [[y, 1], [y + h - 1, -1]]) {
      g.fillRect(sx > 0 ? cx : cx - arm + 1, cy, arm, 1);
      g.fillRect(cx, sy > 0 ? cy : cy - arm + 1, 1, arm);
    }
  }
}

export function squashed(g, x, y, w, h, across, paint) {
  const shown = Math.max(1, Math.round(w * across));
  if (shown >= w) return paint(g, x, y);
  if (!spare || spare[0].width < w || spare[0].height < h) spare = sheet(Math.max(w, spare?.[0].width ?? 0), Math.max(h, spare?.[0].height ?? 0));
  const [canvas, s] = spare;
  s.clearRect(0, 0, canvas.width, canvas.height);
  paint(s, 0, 0);
  g.drawImage(canvas, 0, 0, w, h, x + Math.floor((w - shown) / 2), y, shown, h);
}

export const steps = (now, ms) => Math.floor(now / ms);

export const ease = (p) => 1 - (1 - p) * (1 - p);

export const span = (now, from, ms) => Math.min(1, Math.max(0, (now - from) / ms));
