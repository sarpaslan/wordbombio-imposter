import { rect, sheet, tone } from "./draw.js";
import { C } from "./palette.js";

const CELL = 16;

let made = null;

export function cloth(w, h) {
  if (made && made.width === w && made.height === h) return made;
  const [canvas, g] = sheet(w, h);
  rect(g, 0, 0, w, h, C.felt);
  for (let y = 0; y < h; y += CELL) {
    for (let x = (y / CELL) % 2 ? CELL : 0; x < w; x += CELL * 2) tone(g, x, y, CELL, CELL, C.pine, "quarter");
  }
  made = canvas;
  return made;
}
