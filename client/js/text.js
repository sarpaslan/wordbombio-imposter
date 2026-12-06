import { sheet } from "./draw.js";
import { ALIKE, MAIN, MARKS, MICRO } from "./glyphs.js";

const ABOVE = 2;
const FONTS = { main: { rows: 11, cap: 7, px: 11 }, micro: { rows: 9, cap: 5, px: 9 } };
const RASTER_ABOVE = 6;
const RASTER_TALL = 20;
const INK_AT = 105;
const INK_FINE = 76;
const KEPT = 800;
const TIDY = [
  [/[\u2018\u2019\u02bc]/g, "'"],
  [/[\u201c\u201d]/g, '"'],
  [/[\u2010-\u2015\u2212]/g, "-"],
  [/\u2026/g, "..."],
  [/\s/g, " "],
];
const WIDE = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;
const FINE = /[\u0590-\u0fff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff]/;

function parse(strips) {
  const set = new Map();
  for (const [chars, ...rows] of strips) {
    const cells = rows.map((row) => row.split(" "));
    [...chars].forEach((ch, i) => {
      const dots = [];
      cells.forEach((cell, y) => [...cell[i]].forEach((c, x) => c === "#" && dots.push([x, y])));
      set.set(ch, { w: cells[0][i].length, dots });
    });
  }
  set.set(" ", { w: 2, dots: [] });
  return set;
}

const sets = { main: parse(MAIN), micro: parse(MICRO) };
const bare = { i: sets.main.get("\u0131"), j: { w: 2, dots: sets.main.get("j").dots.filter(([, y]) => y > 1) } };
const sprites = new Map();
const widths = new Map();
const [, probe] = sheet(1, 1);

function compose(font, ch) {
  const [base, ...marks] = [...ch.normalize("NFD")];
  const over = marks.filter((m) => MARKS[m] && !MARKS[m].below);
  const under = marks.filter((m) => MARKS[m]?.below);
  if (over.length > 1 || under.length > 1 || over.length + under.length !== marks.length) return null;
  const glyph = (font === "main" && over.length && bare[base]) || sets[font].get(base) || sets[font].get(ALIKE[base]);
  if (!glyph) return null;
  const w = Math.max(glyph.w, ...marks.map((m) => MARKS[m].art[0].length));
  const shift = Math.floor((w - glyph.w) / 2);
  const dots = glyph.dots.map(([x, y]) => [x + shift, y]);
  const tall = font === "micro" || glyph.dots.some(([, y]) => y < 2);
  for (const m of marks) {
    const { art, below } = MARKS[m];
    const left = Math.floor((w - art[0].length) / 2);
    const top = below ? FONTS[font].cap : tall ? -2 : art.length > 1 ? -1 : 0;
    art.forEach((row, y) => [...row].forEach((c, x) => c === "#" && dots.push([left + x, top + y])));
  }
  return { w, dots };
}

function shape(font, text) {
  const set = sets[font];
  const out = [];
  for (const ch of text) {
    let glyph = set.get(ch);
    if (glyph === undefined) {
      glyph = compose(font, ch);
      set.set(ch, glyph);
    }
    if (!glyph) return null;
    out.push(glyph);
  }
  return out;
}

function tidy(text, font) {
  let out = String(text).normalize("NFC");
  for (const [from, to] of TIDY) out = out.replace(from, to);
  return font === "micro" ? out.toUpperCase() : out;
}

function plan(text, font) {
  const clean = tidy(text, font);
  return { font, clean, glyphs: shape(font, clean) };
}

const rasterFont = (clean, font) => `${FONTS[font].px + (WIDE.test(clean) ? 1 : 0)}px system-ui, sans-serif`;

function measure({ clean, glyphs, font }) {
  if (!glyphs) {
    probe.font = rasterFont(clean, font);
    return clean ? Math.ceil(probe.measureText(clean).width) + 2 : 0;
  }
  let w = 0;
  for (const glyph of glyphs) w += glyph.w + 1;
  return Math.max(0, w - 1);
}

function raster(clean, color, w, font) {
  const [canvas, g] = sheet(w, RASTER_TALL);
  g.font = rasterFont(clean, font);
  g.fillStyle = color;
  const inked = FINE.test(clean) || g.measureText(clean).width > w - 2 ? INK_FINE : INK_AT;
  g.fillText(clean, 1, RASTER_ABOVE + FONTS[font].cap, w - 2);
  const image = g.getImageData(0, 0, canvas.width, RASTER_TALL);
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = rgb[0];
    image.data[i + 1] = rgb[1];
    image.data[i + 2] = rgb[2];
    image.data[i + 3] = image.data[i + 3] >= inked ? 255 : 0;
  }
  g.putImageData(image, 0, 0);
  return { canvas, w, above: RASTER_ABOVE, heavy: true };
}

function trim(map) {
  if (map.size <= KEPT) return;
  let extra = map.size - KEPT / 2;
  for (const key of map.keys()) {
    if (extra-- <= 0) break;
    map.delete(key);
  }
}

function sprite(text, font, color, squeeze) {
  const key = `${font}${color}${squeeze}${text}`;
  let made = sprites.get(key);
  if (made) return made;
  const laid = plan(text, font);
  const w = measure(laid);
  if (!laid.glyphs) made = raster(laid.clean, color, Math.max(3, Math.min(w, squeeze)), font);
  else {
    const [canvas, g] = sheet(w, FONTS[font].rows);
    g.fillStyle = color;
    let x = 0;
    for (const glyph of laid.glyphs) {
      for (const [dx, dy] of glyph.dots) g.fillRect(x + dx, ABOVE + dy, 1, 1);
      x += glyph.w + 1;
    }
    made = { canvas, w, above: ABOVE };
  }
  sprites.set(key, made);
  trim(sprites);
  return made;
}

export function width(text, { font = "main", scale = 1 } = {}) {
  const key = `${font}${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    w = measure(plan(text, font));
    widths.set(key, w);
    trim(widths);
  }
  return w * scale;
}

export function put(g, text, x, y, { color, font = "main", scale = 1, align = 0, shadow = null, squeeze = Infinity } = {}) {
  if (!text) return 0;
  const made = sprite(text, font, color, squeeze);
  const w = made.w * scale;
  const left = Math.round(x - w * align);
  const top = y - made.above * scale;
  if (shadow && !made.heavy) g.drawImage(sprite(text, font, shadow, squeeze).canvas, left, top + scale, made.canvas.width * scale, made.canvas.height * scale);
  g.drawImage(made.canvas, left, top, made.canvas.width * scale, made.canvas.height * scale);
  return w;
}

export function clip(text, max, o) {
  if (width(text, o) <= max) return text;
  const chars = [...text];
  while (chars.length > 1 && width(`${chars.join("").trimEnd()}..`, o) > max) chars.pop();
  return `${chars.join("").trimEnd()}..`;
}

function chop(word, max, o) {
  const parts = [];
  let part = "";
  for (const ch of word) {
    if (part && width(part + ch, o) > max) {
      parts.push(part);
      part = "";
    }
    part += ch;
  }
  if (part) parts.push(part);
  return parts;
}

export function wrap(text, max, o, most = Infinity) {
  const lines = [];
  let line = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const tried = line ? `${line} ${word}` : word;
    if (width(tried, o) <= max) {
      line = tried;
      continue;
    }
    if (line) lines.push(line);
    const parts = width(word, o) > max ? chop(word, max, o) : [word];
    line = parts.pop();
    lines.push(...parts);
  }
  if (line) lines.push(line);
  if (lines.length <= most) return lines;
  const kept = lines.slice(0, most);
  kept[most - 1] = clip(`${kept[most - 1]} ${lines[most]}`, max, o);
  return kept;
}

export function balance(text, max, o) {
  let lines = wrap(text, max, o);
  for (let narrow = max - 6; lines.length > 1 && narrow > max / 2; narrow -= 6) {
    const tried = wrap(text, narrow, o);
    if (tried.length !== lines.length) break;
    lines = tried;
  }
  return lines;
}

export const fits = (text, max, o) => width(text, o) <= max;

export const drawable = (text, font = "main") => plan(text, font).glyphs !== null;
