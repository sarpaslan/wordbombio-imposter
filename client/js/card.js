import { PEEK, cardFace } from "./copy.js";
import { ease, rect, span, squashed, steps } from "./draw.js";
import { C } from "./palette.js";
import { reached } from "./read.js";
import { sfx } from "./sound.js";
import { PIP, cardBack, cardFront, glance, mask } from "./sprites.js";
import { inside } from "./stage.js";
import { clip, fits, put } from "./text.js";

const FLIP_AFTER_MS = 560;
const FLIP_MS = 300;
const SLIDE_MS = 360;
const FLIP_STEPS = 6;

let hidden = false;
let dealing = false;
let round = -1;
let live = false;
let shuffling = false;
let face = null;
let role = null;
let turn = { up: false, at: -Infinity };
let dealt = -Infinity;

function show(up, instant) {
  if (turn.up === up) return;
  turn = { up, at: instant ? -Infinity : performance.now() };
}

function deal() {
  dealing = true;
  show(false, true);
  dealt = performance.now();
  sfx.deal();
  setTimeout(() => {
    dealing = false;
    show(!hidden);
  }, FLIP_AFTER_MS);
}

export const overCard = (p, D) => live && inside(p, D.card);

export function tapCard(p, D) {
  if (!overCard(p, D)) return false;
  if (dealing) return true;
  hidden = !hidden;
  show(!hidden);
  sfx.flip();
  return true;
}

export const carded = () => live || shuffling;

export function updateCard(sc, prev) {
  const { s, k } = sc;
  live = !!k.role && reached(s, "deal");
  shuffling = s?.phase === "shuffle" && !!sc.seat;
  if (!live) {
    show(false, true);
    if (!shuffling) round = -1;
    return;
  }
  face = cardFace(sc);
  role = k.role;
  if (s.round !== round) {
    round = s.round;
    hidden = false;
    if (prev?.s) return deal();
  }
  if (!dealing) show(!hidden, !prev?.s);
}

function word(g, text, x, y, w, room, color) {
  const big = fits(text, w - 10, { scale: 2 });
  put(g, big ? text : clip(text, w - 8, {}), x + w / 2, y + Math.floor((room - (big ? 14 : 7)) / 2), { color, scale: big ? 2 : 1, align: 0.5 });
}

function front(g, x, y, w, h, now) {
  const mid = x + w / 2;
  if (role === "imposter") {
    cardFront(g, x, y, w, h, { fill: C.red, shade: C.wine });
    put(g, face.kicker, mid, y + 5, { color: C.paper, font: "micro", align: 0.5 });
    mask(g, x + Math.floor((w - 17) / 2), y + 13, glance(now), "ink");
    word(g, face.big, x, y + 22, w, h - 37, C.paper);
    put(g, fits(face.small, w - 8, {}) ? face.small : clip(face.short, w - 8, {}), mid, y + h - 14, { color: C.paper, align: 0.5 });
    return;
  }
  const watching = role === "audience";
  cardFront(g, x, y, w, h, watching ? { fill: C.dusk, shade: C.night } : undefined);
  if (!watching) {
    g.drawImage(PIP, x + 4, y + 4);
    g.drawImage(PIP, x + w - 7, y + h - 9);
  }
  put(g, face.kicker, mid, y + 5, { color: watching ? C.tan : C.sand, font: "micro", align: 0.5 });
  word(g, face.big, x, y + 12, w, h - 29, watching ? C.paper : C.ink);
  put(g, clip(face.small, w - 10, {}), mid, y + h - 14, { color: watching ? C.tan : C.sand, align: 0.5 });
}

function back(g, x, y, w, h, hint) {
  cardBack(g, x, y, w, h);
  mask(g, x + Math.floor((w - 17) / 2), y + Math.floor((h - 9) / 2) - (hint ? 4 : 0), 1, "navy");
  if (!hint) return;
  rect(g, x + 3, y + h - 15, w - 6, 10, C.navy);
  put(g, PEEK, x + w / 2, y + h - 13, { color: C.paper, font: "micro", align: 0.5 });
}

function riffle(g, r, now) {
  const beat = steps(now, 110) % 4;
  back(g, r.x + [-7, 0, 7, 0][beat], r.y + 2, r.w, r.h, false);
  back(g, r.x, r.y - [0, 2, 0, 2][beat], r.w, r.h, false);
}

export function drawCard(g, D, now) {
  const r = D.card;
  if (shuffling && !live) return riffle(g, r, now);
  if (!live) return;
  const slid = ease(span(now, dealt, SLIDE_MS));
  const x = r.x - Math.round((1 - slid) * (r.w + 12));
  const flip = Math.round(span(now, turn.at, FLIP_MS) * FLIP_STEPS) / FLIP_STEPS;
  const up = flip < 0.5 ? !turn.up : turn.up;
  const lift = Math.round(Math.sin(Math.PI * flip) * 3);
  squashed(g, x, r.y - lift, r.w, r.h, Math.abs(Math.cos(Math.PI * flip)), (c, cx, cy) => (up ? front(c, cx, cy, r.w, r.h, now) : back(c, cx, cy, r.w, r.h, hidden && !dealing)));
}
