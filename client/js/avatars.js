import { rect, sheet, tone } from "./draw.js";
import { C, posterize } from "./palette.js";
import { put } from "./text.js";

const RETRY_MS = 4000;
const OVER = 4;
const TILES = [C.red, C.sky, C.amber, C.moss, C.wine, C.navy, C.dusk];

const faces = new Map();

function hash(text) {
  let h = 0;
  for (const ch of text) h = (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0;
  return h;
}

const initial = (name) => ([...name.trim()][0] || "?").toUpperCase();

function lettered(sid, letter, size) {
  const [canvas, g] = sheet(size, size);
  rect(g, 0, 0, size, size, TILES[hash(sid) % TILES.length]);
  tone(g, 0, size - Math.floor(size / 3), size, size, C.ink, "quarter");
  const scale = size >= 14 ? 2 : 1;
  put(g, letter, size / 2, Math.floor((size - 7 * scale) / 2), { color: C.paper, scale, align: 0.5, shadow: C.ink });
  return canvas;
}

function pixelated(image, size) {
  const big = size * OVER;
  const [soft, s] = sheet(big, big);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  rect(s, 0, 0, big, big, C.tan);
  s.imageSmoothingEnabled = true;
  s.imageSmoothingQuality = "high";
  s.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, big, big);
  const [canvas, g] = sheet(size, size);
  try {
    const from = s.getImageData(0, 0, big, big).data;
    const out = g.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const sum = [0, 0, 0];
        for (let dy = 0; dy < OVER; dy++) {
          for (let dx = 0; dx < OVER; dx++) {
            const i = ((y * OVER + dy) * big + x * OVER + dx) * 4;
            sum[0] += from[i];
            sum[1] += from[i + 1];
            sum[2] += from[i + 2];
          }
        }
        const o = (y * size + x) * 4;
        for (let c = 0; c < 3; c++) out.data[o + c] = sum[c] / (OVER * OVER);
      }
    }
    posterize(out.data, size);
    g.putImageData(out, 0, 0);
  } catch {
    g.drawImage(soft, 0, 0, size, size);
  }
  return canvas;
}

function ask(sid, face) {
  face.asked = performance.now();
  wb.avatar(sid).then((url) => {
    if (!url || face.image) return;
    const image = new Image();
    image.onload = () => {
      face.image = image;
      face.made.clear();
    };
    image.src = url;
  });
}

export function portrait(sid, name, size) {
  let face = faces.get(sid);
  if (!face) faces.set(sid, (face = { image: null, asked: -Infinity, made: new Map() }));
  if (!face.image && performance.now() - face.asked > RETRY_MS) ask(sid, face);
  const letter = initial(name);
  const key = face.image ? size : `${size}${letter}`;
  let made = face.made.get(key);
  if (!made) face.made.set(key, (made = face.image ? pixelated(face.image, size) : lettered(sid, letter, size)));
  return made;
}
