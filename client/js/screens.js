import { portrait } from "./avatars.js";
import { LOBBY, SCREEN, YOU } from "./copy.js";
import { box, corners, rect, steps, tone } from "./draw.js";
import { burst } from "./fx.js";
import { C } from "./palette.js";
import { entered } from "./read.js";
import { sfx } from "./sound.js";
import { eyes, frame, glance, tag } from "./sprites.js";
import { inside, view } from "./stage.js";
import { balance, clip, put, width, wrap } from "./text.js";

const TITLE = "IMPOSTER";
const ODD = Math.floor(Math.random() * TITLE.length);
const TOP_COLORS = [C.gold, C.sky, C.paper];
const DROP = [-9, -5, -2, 1, 0];
const DROP_MS = 45;
const STAGGER_MS = 60;
const PEEKS = [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 4, 2, 0, 0, 0, 2, 4];
const PEEK_MS = 240;
const LINE = 10;
const LETTER = { w: 14, h: 20, gap: 2 };
const WHO = { w: 40, h: 38, face: 20 };
const ROW = { w: 200, h: 22, gap: 2, between: 6, least: 120 };

const seen = new Map();
let kind = "";
let since = 0;
let scene = null;
let people = [];
let hovered = "";

function screenKind(sc) {
  if (!sc.s) return "connecting";
  if (!sc.online) return "offline";
  return ["lobby", "short", "final"].includes(sc.s.phase) ? sc.s.phase : "";
}

const hasProfile = (sid) => typeof wb.profile === "function" && !!wb.player(sid);

function person(g, sid, x, y, w, h) {
  if (!hasProfile(sid)) return;
  people.push({ sid, x, y, w, h });
  if (hovered === sid) corners(g, x, y, w, h, C.gold);
}

const personAt = (p) => people.find((r) => inside(p, r))?.sid ?? "";

export function hoverScreen(p) {
  hovered = personAt(p);
  return !!hovered;
}

export function tapScreen(p) {
  const sid = personAt(p);
  if (sid) wb.profile(sid);
}

const drop = (now, from) => DROP[Math.max(0, Math.floor((now - from) / DROP_MS))] ?? 0;

function lobbyPlan(W, s, o) {
  const wide = Math.min(W - 10, 290);
  const tagline = balance(LOBBY.tagline, wide, {});
  const rules = LOBBY.steps.map((text) => wrap(text, wide - 25, {}));
  const note = rules.reduce((sum, lines) => sum + lines.length * LINE + 3, 0) + 8;
  const per = Math.max(1, Math.floor(wide / WHO.w));
  const rows = Math.max(1, Math.ceil(s.seats.length / per));
  const wait = balance(s.seats.length >= s.min ? LOBBY.wait : LOBBY.need(s.min), wide, {});
  const settings = o ? balance(LOBBY.settings(o), wide, {}) : [];
  const points = balance(LOBBY.points, wide, {});
  const h = 33 + tagline.length * LINE + 5 + note + 8 + rows * WHO.h + 2 + (wait.length + settings.length) * LINE + 4 + points.length * LINE;
  return { wide, tagline, rules, note, per, rows, wait, settings, points, h };
}

function lobby(g, W, H, s, o, now) {
  const p = lobbyPlan(W, s, o);
  const left = Math.floor((W - p.wide) / 2);
  const mid = W / 2;
  const across = TITLE.length * (LETTER.w + LETTER.gap) - LETTER.gap;
  let y = Math.max(2, Math.floor((H - p.h) / 2)) + 7;
  [...TITLE].forEach((ch, i) => {
    const from = since + i * STAGGER_MS;
    if (now < from) return;
    const odd = i === ODD;
    const x = Math.floor(mid - across / 2) + i * (LETTER.w + LETTER.gap);
    const top = y + drop(now, from) + (odd ? 2 : 0);
    if (odd) eyes(g, x + 2, top + 1 - PEEKS[steps(now, PEEK_MS) % PEEKS.length], glance(now));
    box(g, x, top, LETTER.w, LETTER.h, odd ? C.red : C.paper, { lip: 2, shade: odd ? C.wine : C.tan });
    put(g, ch, x + LETTER.w / 2, top + 2, { color: odd ? C.paper : C.ink, scale: 2, align: 0.5 });
  });
  y += 27;
  for (const line of p.tagline) {
    put(g, line, mid, y, { color: C.paper, align: 0.5, shadow: C.pine });
    y += LINE;
  }
  y += 5;
  box(g, left, y, p.wide, p.note, C.paper, { lip: 2, shade: C.tan });
  let at = y + 5;
  p.rules.forEach((lines, i) => {
    tag(g, left + 5, at - 2, String(i + 1));
    for (const line of lines) {
      put(g, line, left + 19, at, { color: C.ink });
      at += LINE;
    }
    at += 3;
  });
  y += p.note + 8;
  s.seats.forEach((seat, i) => {
    const row = Math.floor(i / p.per);
    const inRow = Math.min(p.per, s.seats.length - row * p.per);
    const x = Math.floor(mid - (inRow * WHO.w) / 2) + (i % p.per) * WHO.w;
    const top = y + row * WHO.h + drop(now, seen.get(seat.sid) ?? 0);
    frame(g, x + (WHO.w - WHO.face - 4) / 2, top, WHO.face, portrait(seat.sid, seat.name, WHO.face));
    put(g, clip(seat.name, WHO.w - 2, {}), x + WHO.w / 2, top + WHO.face + 7, { color: C.paper, align: 0.5, shadow: C.pine });
    person(g, seat.sid, x + 1, y + row * WHO.h - 2, WHO.w - 2, WHO.h);
  });
  y += p.rows * WHO.h + 2;
  for (const line of p.wait) {
    put(g, line, mid, y, { color: s.seats.length >= s.min ? C.paper : C.gold, align: 0.5, shadow: C.pine });
    y += LINE;
  }
  for (const line of p.settings) {
    put(g, line, mid, y, { color: C.tan, align: 0.5, shadow: C.pine });
    y += LINE;
  }
  y += 4;
  for (const line of p.points) {
    put(g, line, mid, y, { color: C.tan, align: 0.5, shadow: C.pine });
    y += LINE;
  }
}

function standings(W, H, s) {
  const ranked = s.seats.filter((seat) => !seat.gone).sort((a, b) => b.score - a.score);
  const most = Math.max(1, Math.floor((H - 40) / (ROW.h + ROW.gap)));
  const cols = Math.max(1, Math.ceil(ranked.length / most));
  const per = Math.max(1, Math.ceil(ranked.length / cols));
  const w = Math.min(ROW.w, Math.floor((W - 8 - (cols - 1) * ROW.between) / cols));
  const left = Math.floor((W - cols * w - (cols - 1) * ROW.between) / 2);
  const top = Math.max(2, Math.floor((H - per * (ROW.h + ROW.gap) - 28) / 2));
  const rows = ranked.map((seat, i) => ({
    seat,
    rank: ranked.findIndex((other) => other.score === seat.score) + 1,
    x: left + Math.floor(i / per) * (w + ROW.between),
    y: top + 12 + (i % per) * (ROW.h + ROW.gap),
    after: i * STAGGER_MS,
  }));
  return { rows, w, top, foot: top + 16 + per * (ROW.h + ROW.gap) };
}

function final(g, W, H, s, me, now) {
  tone(g, 0, 0, g.canvas.width, g.canvas.height, C.pine);
  const plan = standings(W, H, s);
  put(g, SCREEN.final, W / 2, plan.top, { color: C.tan, font: "micro", align: 0.5 });
  for (const { seat, rank, x, y, after } of plan.rows) {
    if (now < since + after) continue;
    const top = y + drop(now, since + after);
    const first = rank === 1;
    const points = String(seat.score);
    box(g, x, top, plan.w, ROW.h, first ? C.gold : C.paper, { lip: 2, shade: first ? C.amber : C.tan });
    put(g, String(rank), x + 9, top + 6, { color: first ? C.ink : C.sand, align: 0.5 });
    rect(g, x + 16, top + 3, 14, 14, C.ink);
    g.drawImage(portrait(seat.sid, seat.name, 12), x + 17, top + 4);
    put(g, clip(seat.sid === me ? `${seat.name} ${YOU}` : seat.name, plan.w - 44 - width(points, { scale: 2 }), {}), x + 34, top + 6, { color: C.ink });
    put(g, points, x + plan.w - 5, top + 3, { color: C.ink, scale: 2, align: 1 });
    person(g, seat.sid, x - 1, y - 1, plan.w + 2, ROW.h + 2);
  }
  put(g, SCREEN.back, W / 2, plan.foot, { color: C.tan, align: 0.5, shadow: C.ink });
}

function message(g, W, H, [title, line], now) {
  tone(g, 0, 0, g.canvas.width, g.canvas.height, C.pine);
  const wide = Math.min(W - 24, 220);
  const head = balance(title, wide, {});
  const tail = line ? balance(line, wide, {}) : [];
  const h = (head.length + tail.length) * LINE + (tail.length ? 14 : 20);
  let y = Math.floor((H - h) / 2);
  box(g, Math.floor((W - wide) / 2) - 8, y - 2, wide + 16, h + 4, C.night, { lip: 2, shade: C.ink });
  y += 6;
  for (const text of head) {
    put(g, text, W / 2, y, { color: C.paper, align: 0.5 });
    y += LINE;
  }
  y += 2;
  for (const text of tail) {
    put(g, text, W / 2, y, { color: C.sand, align: 0.5 });
    y += LINE;
  }
  if (tail.length) return;
  for (let i = 0; i < 3; i++) rect(g, Math.floor(W / 2) - 6 + i * 5, y + 2 - (steps(now, 160) % 4 === i ? 2 : 0), 2, 2, C.gold);
}

export function screenFits(sc, W, H) {
  const now = screenKind(sc);
  if (now === "lobby") return lobbyPlan(W, sc.s, sc.o).h + 4 <= H;
  if (now === "final") return standings(W, H, sc.s).w >= ROW.least;
  return true;
}

export function updateScreen(sc, prev) {
  const next = screenKind(sc);
  const now = performance.now();
  if (next !== kind) {
    kind = next;
    people = [];
    hovered = "";
    since = now;
  }
  scene = sc;
  if (next !== "lobby") seen.clear();
  else {
    for (const sid of seen.keys()) if (!sc.s.seats.some((seat) => seat.sid === sid)) seen.delete(sid);
    for (const seat of sc.s.seats) if (!seen.has(seat.sid)) seen.set(seat.sid, prev?.s?.phase === "lobby" ? now : -Infinity);
  }
  if (!entered(sc, prev, "final")) return;
  const plan = standings(view.w, view.h, sc.s);
  for (const row of plan.rows) if (row.rank === 1) burst(row.x + plan.w / 2, row.y + ROW.h / 2, TOP_COLORS, { count: 22, delay: 350 + row.after, reach: 1.3 });
  sfx.chime(0.3);
}

export const covered = () => !!kind;

export function drawScreen(g, W, H, now) {
  if (!kind) return;
  people = [];
  if (kind === "lobby") return lobby(g, W, H, scene.s, scene.o, now);
  if (kind === "final") return final(g, W, H, scene.s, scene.me, now);
  message(g, W, H, kind === "short" ? SCREEN.short(scene.s.min) : SCREEN[kind], now);
}
