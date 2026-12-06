import { box, rect, sheet, tone } from "./draw.js";
import { C } from "./palette.js";
import { put, width } from "./text.js";

const KEY = { k: C.ink, d: C.dusk, p: C.paper, r: C.red, y: C.gold, a: C.amber, b: C.sky };

function art(rows, swap = {}) {
  const [canvas, g] = sheet(rows[0].length, rows.length);
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c === ".") return;
      g.fillStyle = swap[c] ?? KEY[c];
      g.fillRect(x, y, 1, 1);
    }),
  );
  return canvas;
}

const MASK_ROWS = [
  "..kkkkkkkkkkkkk..",
  ".krrrrrrrrrrrrrk.",
  "krrpppprrrpppprrk",
  "krrpppprrrpppprrk",
  "krrrrrrrrrrrrrrrk",
  ".krrrrrkkkrrrrrk.",
  "..kkkkk...kkkkk..",
];

const MASKS = {
  red: { art: art(MASK_ROWS), body: C.red, pupil: C.ink },
  ink: { art: art(MASK_ROWS, { r: C.ink }), body: C.ink, pupil: C.ink },
  navy: { art: art(MASK_ROWS, { r: C.navy, k: C.navy }), body: C.navy, pupil: C.navy },
};

const EYES = art([".kkk.kkk.", "kpppkpppk", "kpppkpppk", "kpppkpppk", "kpppkpppk", "kpppkpppk"]);

export const BOMB = art(["...ddd...", ".ddkkkdd.", ".dkpkkkd.", "dkpkkkkkd", "dkkkkkkkd", "dkkkkkkkd", ".dkkkkkd.", ".ddkkkdd.", "...ddd..."]);

export const SPARKS = [
  art(["..y..", ".ypy.", "ypppy", ".ypy.", "..y.."]),
  art(["y...y", ".r.r.", "..p..", ".r.r.", "y...y"]),
  art(["..y..", ".ypy.", "ypppy", ".ypy.", "..y.."]),
  art([".....", "..r..", ".ryr.", "..r..", "....."]),
];

export const CHECK = art(["....k", "...k.", "k.k..", ".k..."]);

export const STAR = art(["..y..", "yyyyy", ".yyy.", "yy.yy", "y...y"]);

export const BUBBLE = art([".kkkkkkkkkkk.", "kpppppppppppk", "kpppppppppppk", "kpppppppppppk", "kpppppppppppk", ".kkppkkkkkkk.", "..kpk........", "..kk........."]);

export const RETURN = art(["......p", "......p", "..p...p", ".pppppp", "..p...."]);

export const YOU = art(["kkkkkkk", "kyyyyyk", ".kyyyk.", "..kyk..", "...k..."]);

export const PIP = art([".b.", "bbb", ".b."]);

const CHIP_LEFT = ["..kk", ".kyy", "kyyy", "kyyy", "kyyy", "kyyy", "kyaa", ".kaa", "..kk"];
const CHIP_MID = "kyyyyyaak";
const STAMP_LEAN = 2;

const chips = new Map();
const stamps = new Map();

const LOOKS = [1, 1, 1, 2, 2, 2, 1, 0, 0, 0, 2, 2, 1, -1, 1, 1];
const LOOK_MS = 420;

export function glance(now, seed = 0) {
  return LOOKS[(Math.floor(now / LOOK_MS) + seed) % LOOKS.length];
}

export function mask(g, x, y, look, kind = "red") {
  const { art: made, body, pupil } = MASKS[kind];
  g.drawImage(made, x, y);
  for (const eye of [3, 10]) {
    if (look < 0) rect(g, x + eye, y + 2, 4, 1, body);
    else rect(g, x + eye + look, y + 2, 2, 2, pupil);
  }
}

export function eyes(g, x, y, look) {
  g.drawImage(EYES, x, y);
  for (const eye of [1, 5]) {
    if (look < 0) rect(g, x + eye, y + 1, 3, 2, C.ink);
    else rect(g, x + eye + look, y + 2, 1, 2, C.ink);
  }
}

export function tag(g, x, y, label, { fill = C.gold, shade = C.amber, color = C.ink } = {}) {
  const w = width(label) + 4;
  box(g, x, y, w, 11, fill, { lip: 1, shade });
  put(g, label, x + 2, y + 2, { color });
  return w;
}

export const tagWidth = (label) => width(label) + 4;

export function chip(label) {
  let made = chips.get(label);
  if (made) return made;
  const inner = Math.max(1, width(label, { font: "micro" }) - 2);
  const mid = (i) => CHIP_MID[i].repeat(inner);
  made = art(CHIP_LEFT.map((left, i) => left + mid(i) + [...left].reverse().join("")));
  put(made.getContext("2d"), label, 3, 2, { color: C.ink, font: "micro" });
  chips.set(label, made);
  return made;
}

export function stamp(label, color) {
  const key = `${label}${color}`;
  let made = stamps.get(key);
  if (made) return made;
  const w = width(label) + 8;
  const h = 13;
  const [flat, f] = sheet(w, h);
  box(f, 0, 0, w, h, color, { edge: color });
  rect(f, 2, 1, w - 4, 1, C.paper);
  rect(f, 2, h - 2, w - 4, 1, C.paper);
  rect(f, 1, 2, 1, h - 4, C.paper);
  rect(f, w - 2, 2, 1, h - 4, C.paper);
  const [canvas, g] = sheet(w + STAMP_LEAN, h);
  for (let y = 0; y < h; y++) g.drawImage(flat, 0, y, w, 1, Math.floor(((h - 1 - y) * (STAMP_LEAN + 1)) / h), y, w, 1);
  put(g, label, 4 + STAMP_LEAN / 2, 3, { color: C.paper });
  g.globalCompositeOperation = "destination-out";
  tone(g, 0, 0, w + STAMP_LEAN, h, C.ink, "sparse");
  made = canvas;
  stamps.set(key, made);
  return made;
}

export function cardBack(g, x, y, w, h, lip = 2) {
  box(g, x, y, w, h, C.paper, { lip, shade: C.tan });
  const inset = lip > 1 ? 3 : 2;
  rect(g, x + inset, y + inset, w - inset * 2, h - inset * 2 - lip, C.sky);
  tone(g, x + inset, y + inset, w - inset * 2, h - inset * 2 - lip, C.navy, "lattice", true);
}

export function cardFront(g, x, y, w, h, { fill = C.paper, shade = C.tan, lip = 2 } = {}) {
  box(g, x, y, w, h, fill, { lip, shade });
}

export function frame(g, x, y, size, picture, edge = C.paper) {
  box(g, x, y, size + 4, size + 4, edge);
  rect(g, x + 2, y + size + 4, size, 1, C.pine);
  g.drawImage(picture, x + 2, y + 2);
}
