import { portrait } from "./avatars.js";
import { STAMP } from "./copy.js";
import { box, corners, rect, span, squashed, steps, tone } from "./draw.js";
import { burst } from "./fx.js";
import { seatRect } from "./layout.js";
import { C } from "./palette.js";
import { entered, reached, screenPhase } from "./read.js";
import { sfx } from "./sound.js";
import { BUBBLE, CHECK, STAR, YOU, cardBack, cardFront, chip, frame, glance, mask, stamp, tag, tagWidth } from "./sprites.js";
import { inside } from "./stage.js";
import { clip, drawable, fits, put, width, wrap } from "./text.js";

const FLIP_STAGGER_MS = 300;
const FLIP_MS = 330;
const FLIP_STEPS = 6;
const VOTE_STAGGER_MS = 140;
const LAND_MS = 650;
const FLY_MS = 460;
const DROP_MS = 200;
const GAIN_AFTER_MS = 500;
const SLAM_MS = 90;
const SHAKE_MS = 60;
const SHAKE = [-2, 2, -2, 1, -1, 0];
const POP = [3, 5, 4, 2, 1, 0];
const SQUEEZE = 0.6;
const CLUE_FITS = [
  { font: "main", cap: 7, lines: 1, step: 8 },
  { font: "micro", cap: 5, lines: 1, step: 6 },
  { font: "main", cap: 7, lines: 2, step: 8 },
  { font: "micro", cap: 5, lines: 2, step: 6, last: true },
];
const CREW_COLORS = [C.sky, C.gold, C.paper];
const IMPOSTER_COLORS = [C.red, C.gold, C.paper];

const tiles = new Map();
let shown = [];
let grid = null;
let hovered = "";
let pick = () => {};

export function onSeatPick(fn) {
  pick = fn;
}

const fresh = (sid) => ({ sid, typing: 0, carded: false, cardAt: 0, up: false, flipAt: 0, stamp: "", stampAt: 0, shakeAt: -Infinity, gain: false, gainAt: 0, chips: new Map() });

function paint(tile, seat, i, sc, at) {
  const { s, k, me } = sc;
  const up = reached(s, "reveal");
  const out = reached(s, "verdict");
  const known = seat.clue ?? k.clues[seat.sid] ?? null;
  const carded = up || (s.phase === "clue" && (seat.done || known !== null));
  const mark = out ? (seat.sid === s.imposter ? "imposter" : seat.sid === s.accused ? "crew" : "") : "";
  const gain = s.phase === "result" && seat.gain > 0;
  if (carded && !tile.carded) tile.cardAt = at.moving ? at.now : -Infinity;
  if (up && !tile.up) tile.flipAt = at.flip ? at.now + i * FLIP_STAGGER_MS : -Infinity;
  if (mark && !tile.stamp) tile.stampAt = at.land ? at.now + at.land : -Infinity;
  if (gain && !tile.gain) tile.gainAt = at.moving ? at.now + GAIN_AFTER_MS : -Infinity;
  Object.assign(tile, {
    seat,
    index: i,
    carded,
    up,
    gain,
    stamp: mark,
    peek: up ? "" : (known ?? ""),
    me: seat.sid === me,
    known: k.imposter === seat.sid,
    pickable: s.phase === "vote" && !!sc.seat && seat.sid !== me && !seat.gone,
    picked: s.phase === "vote" && k.votes[me] === seat.sid,
    guessing: s.phase === "guess" && seat.sid === s.imposter,
  });
  const typingLeft = seat.sid === me ? 0 : seat.typing - wb.now();
  if (typingLeft > 0) tile.typing = at.now + typingLeft;
  if (!((s.phase === "clue" && !seat.done) || tile.guessing)) tile.typing = 0;
}

function tally(sc, at, staggered) {
  const { s, k } = sc;
  const votes = reached(s, "verdict") ? s.votes : s?.phase === "vote" ? k.votes : {};
  for (const tile of tiles.values()) {
    for (const voter of tile.chips.keys()) if (votes[voter] !== tile.sid) tile.chips.delete(voter);
  }
  let order = 0;
  for (const [voter, target] of Object.entries(votes)) {
    const tile = tiles.get(target);
    if (!tile || !tiles.has(voter) || tile.chips.has(voter)) continue;
    const delay = staggered ? order++ * VOTE_STAGGER_MS : 0;
    tile.chips.set(voter, at.moving ? at.now + delay : -Infinity);
    if (at.moving) setTimeout(sfx.pop, delay + FLY_MS);
  }
}

function heart(tile) {
  const r = seatRect(grid, tile.index);
  return { x: r.x + r.w / 2, y: r.y + grid.size.head + grid.size.face / 2 + 2 };
}

function moments(sc, prev, land) {
  const s = sc.s;
  if (entered(sc, prev, "reveal")) s.seats.forEach((_, i) => sfx.flip(0.1 + (i * FLIP_STAGGER_MS) / 1000));
  if (entered(sc, prev, "verdict")) {
    const accused = tiles.get(s.accused ?? "");
    if (accused) accused.shakeAt = performance.now() + land;
    for (const tile of shown) {
      if (!tile.stamp) continue;
      const { x, y } = heart(tile);
      burst(x, y + 4, [tile.stamp === "imposter" ? C.red : C.navy, C.paper], { count: 10, delay: land, reach: 0.8 });
    }
    sfx.stamp(land / 1000);
  }
  if (entered(sc, prev, "result")) {
    const imposter = tiles.get(s.imposter ?? "");
    const mine = s.seats.find((seat) => seat.sid === sc.me);
    if (s.outcome === "busted") {
      for (const tile of shown) {
        if (tile.seat.gain <= 0 || tile.seat.gone) continue;
        const { x, y } = heart(tile);
        burst(x, y, CREW_COLORS, { count: 12 });
      }
    } else if (imposter && s.outcome !== "left") {
      const { x, y } = heart(imposter);
      burst(x, y, IMPOSTER_COLORS, { count: 20, reach: 1.2 });
    }
    if (!mine || mine.gain > 0) sfx.chime();
    else sfx.sour();
  }
}

export function updateSeats(sc, prev, L) {
  const s = sc.s;
  const seats = s && !screenPhase(s) ? s.seats : [];
  grid = L?.seats ?? null;
  for (const sid of tiles.keys()) if (!seats.some((seat) => seat.sid === sid)) tiles.delete(sid);
  const verdict = entered(sc, prev, "verdict");
  const at = {
    now: performance.now(),
    moving: !!prev?.s && !entered(sc, prev, "shuffle"),
    flip: entered(sc, prev, "reveal"),
    land: verdict ? Object.keys(s.votes).length * VOTE_STAGGER_MS + LAND_MS : 0,
  };
  shown = seats.map((seat, i) => {
    let tile = tiles.get(seat.sid);
    if (!tile) tiles.set(seat.sid, (tile = fresh(seat.sid)));
    paint(tile, seat, i, sc, at);
    return tile;
  });
  if (!grid) return;
  tally(sc, at, verdict);
  if (prev?.s) moments(sc, prev, at.land);
}

function tileAt(p) {
  if (!grid) return null;
  return shown.find((tile) => tile.pickable && inside(p, seatRect(grid, tile.index))) ?? null;
}

export function hoverSeat(p) {
  hovered = (p && tileAt(p)?.sid) || "";
  return !!hovered;
}

export function tapSeat(p) {
  const tile = tileAt(p);
  if (tile) pick(tile.sid);
  return !!tile;
}

function slot(g, x, y, w, h) {
  tone(g, x + 1, y, w - 2, 1, C.pine);
  tone(g, x + 1, y + h - 1, w - 2, 1, C.pine);
  tone(g, x, y + 1, 1, h - 2, C.pine);
  tone(g, x + w - 1, y + 1, 1, h - 2, C.pine);
}

function clueBack(g, x, y, w, h, lip, peek) {
  cardBack(g, x, y, w, h, lip);
  if (!peek) return;
  const o = { font: fits(peek, w - 12, {}) ? "main" : "micro" };
  const label = clip(peek, w - 12, o);
  const wide = Math.min(w - 8, width(label, o) + 6);
  const top = y + Math.floor((h - lip - 9) / 2);
  rect(g, Math.round(x + (w - wide) / 2), top, wide, 9, C.navy);
  put(g, label, x + w / 2, top + (o.font === "main" ? 1 : 2), { color: C.paper, align: 0.5, font: o.font });
}

function halves(text, room, o) {
  const chars = [...text];
  const cut = Math.ceil(chars.length / 2);
  const lines = [chars.slice(0, cut).join(""), chars.slice(cut).join("")];
  return lines.every((line) => fits(line, room, o)) && lines;
}

function clueFront(g, x, y, w, h, lip, word) {
  cardFront(g, x, y, w, h, word ? { lip } : { lip, fill: C.tan, shade: C.sand });
  const room = w - 6;
  const high = h - lip - 2;
  const text = word ?? "...";
  if (!drawable(text)) {
    put(g, clip(text, Math.floor(room / SQUEEZE), {}), x + w / 2, y + 1 + Math.floor((high - 7) / 2), { color: C.ink, align: 0.5, squeeze: room });
    return;
  }
  for (const fit of CLUE_FITS) {
    const o = { font: fit.font };
    if (fit.cap + (fit.lines - 1) * fit.step > high) continue;
    const lines = fit.lines === 1 ? fits(text, room, o) && [text] : halves(text, room, o) || (fit.last && wrap(text, room, o, 2));
    if (!lines) continue;
    const top = y + 1 + Math.floor((high - fit.cap - (lines.length - 1) * fit.step) / 2);
    lines.forEach((line, i) => put(g, line, x + w / 2, top + i * fit.step, { color: word ? C.ink : C.sand, align: 0.5, font: fit.font }));
    return;
  }
}

function clueCard(g, tile, x, y, w, h, now) {
  if (!tile.carded) return slot(g, x, y, w, h);
  const lip = h >= 20 ? 2 : 1;
  const drop = Math.round((1 - span(now, tile.cardAt, DROP_MS)) * 6);
  const flip = tile.up ? Math.round(span(now, tile.flipAt, FLIP_MS) * FLIP_STEPS) / FLIP_STEPS : 0;
  const lift = Math.round(Math.sin(Math.PI * flip) * 3);
  squashed(g, x, y - drop - lift, w, h, Math.abs(Math.cos(Math.PI * flip)), (c, cx, cy) =>
    flip < 0.5 ? clueBack(c, cx, cy, w, h, lip, tile.peek) : clueFront(c, cx, cy, w, h, lip, tile.seat.clue),
  );
}

function pile(tile, r, top) {
  const made = [...tile.chips].map(([voter, at]) => ({ at, from: tiles.get(voter), art: chip(String((tiles.get(voter)?.index ?? 0) + 1)) }));
  const wide = made.reduce((sum, c) => sum + c.art.width + 1, -1);
  const squeeze = made.length > 1 ? Math.min(1, (r.w - made[made.length - 1].art.width) / (wide - made[made.length - 1].art.width)) : 1;
  let x = r.x + Math.max(0, (r.w - wide) / 2);
  for (const c of made) {
    c.x = Math.round(x);
    c.y = top;
    x += (c.art.width + 1) * squeeze;
  }
  return made;
}

function stamped(g, tile, mid, y, now) {
  const age = now - tile.stampAt;
  if (!tile.stamp || age < 0) return;
  const art = stamp(STAMP[tile.stamp], tile.stamp === "imposter" ? C.red : C.navy);
  const scale = age < SLAM_MS ? 2 : 1;
  const settle = age >= SLAM_MS && age < SLAM_MS * 2 ? 1 : 0;
  g.drawImage(art, Math.round(mid - (art.width * scale) / 2), Math.round(y - (art.height * scale) / 2) + settle, art.width * scale, art.height * scale);
}

function drawTile(g, tile, r, now, flying) {
  const { seat } = tile;
  const { face, head, clue } = grid.size;
  const tight = grid.key === "s";
  const x = r.x + (SHAKE[Math.floor((now - tile.shakeAt) / SHAKE_MS)] ?? 0);
  const fx = x + Math.floor((r.w - face - 4) / 2);
  const fy = r.y + head;
  const nameY = fy + face + 6;
  const clueY = nameY + (tight ? 9 : 10);
  const alarm = tile.guessing && steps(now, 260) % 2 === 0;
  const masked = tile.known || (tile.stamp === "imposter" && now >= tile.stampAt);
  const edge = tile.guessing ? (alarm ? C.gold : C.red) : masked ? C.red : tile.me ? C.gold : C.paper;
  frame(g, fx, fy, face, portrait(seat.sid, seat.name, face), edge);
  if (seat.gone) tone(g, fx + 1, fy + 1, face + 2, face + 2, C.felt);
  if (masked) mask(g, fx + Math.floor((face + 4 - 17) / 2), fy + 2 + Math.floor(face / 8), glance(now, tile.index * 3));
  const hop = tile.pickable && !tile.picked && steps(now + tile.index * 120, 130) % 8 === 0 ? 1 : 0;
  tag(g, fx - 4, fy - 3 - hop, String(tile.index + 1), seat.gone ? { fill: C.tan, shade: C.sand } : undefined);
  if (tile.me) g.drawImage(YOU, fx + Math.floor((face - 3) / 2), r.y - 1 + (steps(now, 420) % 2));
  const score = String(seat.score);
  const beside = x + r.w - (fx + face + 4);
  put(g, score, x + r.w - 1, fy + 1, { color: C.paper, align: 1, shadow: C.pine });
  if (width(score) + 7 <= beside) g.drawImage(STAR, x + r.w - width(score) - 7, fy + 2);
  if (tile.gain && now >= tile.gainAt) {
    const label = `+${seat.gain}`;
    tag(g, x + r.w - tagWidth(label), fy - 11 - (POP[Math.floor((now - tile.gainAt) / 50)] ?? 0), label, { fill: C.sky, shade: C.navy });
  } else if (now < tile.typing) {
    const bx = x + r.w - 13;
    g.drawImage(BUBBLE, bx, fy - 9);
    for (let i = 0; i < 3; i++) rect(g, bx + 3 + i * 3, fy - 7 - (steps(now, 130) % 4 === i ? 1 : 0), 1, 2, C.ink);
  }
  if (seat.done && !tile.stamp) {
    box(g, fx + face - 2, fy + face - 2, 9, 9, C.sky);
    g.drawImage(CHECK, fx + face, fy + face + 1);
  }
  const name = clip(seat.name, r.w, {});
  put(g, name, x + r.w / 2, nameY, { color: seat.gone ? C.tan : tile.me ? C.gold : C.paper, align: 0.5, shadow: C.pine });
  if (seat.gone) rect(g, Math.round(x + (r.w - width(name)) / 2) - 1, nameY + 4, width(name) + 2, 1, C.tan);
  clueCard(g, tile, x + 1, clueY, r.w - 2, clue, now);
  for (const c of pile(tile, { x, w: r.w }, clueY + clue + (tight ? 1 : 2))) {
    if (now < c.at) continue;
    if (now - c.at < FLY_MS && c.from) flying.push(c);
    else g.drawImage(c.art, c.x, c.y);
  }
  stamped(g, tile, fx + face / 2 + 2, fy + 4 + Math.floor(face * 0.66), now);
  if (tile.picked) corners(g, x - 2, r.y - 1, r.w + 4, r.h + 2, C.gold);
  else if (tile.pickable && hovered === tile.sid) corners(g, x - 2, r.y - 1, r.w + 4, r.h + 2, C.paper);
}

export function drawSeats(g, L, now) {
  grid = L.seats;
  const flying = [];
  for (const tile of shown) drawTile(g, tile, seatRect(grid, tile.index), now, flying);
  for (const c of flying) {
    const from = heart(c.from);
    const p = Math.round(span(now, c.at, FLY_MS) * 12) / 12;
    const x = from.x - c.art.width / 2 + (c.x - from.x + c.art.width / 2) * p;
    const y = from.y - 4 + (c.y - from.y + 4) * p - Math.sin(Math.PI * p) * 12;
    g.drawImage(c.art, Math.round(x), Math.round(y));
  }
}
