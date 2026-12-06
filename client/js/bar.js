import { BAR, topicName } from "./copy.js";
import { rect, steps, teeth } from "./draw.js";
import { ember } from "./fx.js";
import { C } from "./palette.js";
import { reached } from "./read.js";
import { sfx } from "./sound.js";
import { BOMB, SPARKS } from "./sprites.js";
import { clip, put, width } from "./text.js";

const LOW_MS = 10000;
const TICK_MS = 5000;
const HURRY_MS = 1000;
const EMBER_MS = 110;
const TIMED = ["clue", "vote", "guess"];
const ROPE_Y = 19;
const ROPE_X = 11;

let scene = null;
let lastSecond = -1;
let hurried = -Infinity;
let sparked = 0;

const msLeft = (ends) => (ends ? Math.max(0, ends - wb.now()) : 0);

export function updateBar(sc) {
  scene = sc;
  tick();
}

export function hurry() {
  hurried = performance.now();
  sfx.hurry();
}

function timing() {
  const s = scene?.s;
  const left = s ? msLeft(s.ends) : 0;
  const timed = left > 0 && TIMED.includes(s.phase);
  return { s, left, timed, second: Math.ceil(left / 1000), low: timed && left <= LOW_MS };
}

function tick() {
  const { left, second, low } = timing();
  if (low && left <= TICK_MS && second !== lastSecond && scene.waiting) sfx.tick();
  lastSecond = second;
}

setInterval(tick, 200);

function fuse(g, L, now, s, left, low) {
  const end = L.W - 6;
  const burning = left > 0 && s.span > 0;
  const lit = burning ? Math.round((end - ROPE_X) * Math.min(1, left / s.span)) : 0;
  for (let x = ROPE_X + lit; x < end; x += 3) rect(g, x, ROPE_Y + 1, 1, 1, C.dusk);
  const twist = low ? [C.red, C.wine] : [C.tan, C.amber];
  for (let x = ROPE_X; x < ROPE_X + lit; x++) {
    const turn = (x >> 1) & 1;
    rect(g, x, ROPE_Y, 1, 1, twist[turn]);
    rect(g, x, ROPE_Y + 1, 1, 1, twist[1 - turn]);
  }
  g.drawImage(BOMB, 1, ROPE_Y - 4);
  if (!burning) return;
  const tip = ROPE_X + lit;
  g.drawImage(SPARKS[steps(now, low ? 70 : 110) % SPARKS.length], tip - 2, ROPE_Y - 2);
  if (now - sparked < EMBER_MS) return;
  sparked = now;
  ember(tip, ROPE_Y - 1, Math.random() < 0.5 ? C.gold : C.red);
}

export function drawBar(g, L, now) {
  const { s, left, timed, second, low } = timing();
  if (!s) return;
  rect(g, 0, 0, g.canvas.width, 23, C.night);
  teeth(g, 0, 23, g.canvas.width, C.night, false);
  const round = s.rounds ? `${s.round}/${s.rounds}` : "";
  put(g, BAR.round, 14, 2, { color: C.sand, font: "micro" });
  put(g, round, 14, 9, { color: C.paper });
  const at = 14 + Math.max(width(BAR.round, { font: "micro" }), width(round)) + 9;
  const clock = timed ? String(second) : "";
  const room = L.W - 6 - (clock ? width(clock, { scale: 2 }) + 6 : 0) - at;
  put(g, BAR.topic, at, 2, { color: C.sand, font: "micro" });
  put(g, clip(reached(s, "deal") ? topicName(s.topic) : "...", room, {}), at, 9, { color: C.paper });
  const hop = now - hurried < HURRY_MS && steps(now, 90) % 2 ? 1 : 0;
  if (clock) put(g, clock, L.W - 6, 2 - hop, { color: low ? C.red : C.gold, scale: 2, align: 1 });
  fuse(g, L, now, s, left, low);
}
