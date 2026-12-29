import { drawBar, hurry, updateBar } from "./bar.js";
import { carded, drawCard, overCard, tapCard, updateCard } from "./card.js";
import { cloth } from "./cloth.js";
import { fringe, rect, teeth } from "./draw.js";
import { drawFx } from "./fx.js";
import { besideLayout, besideScale, dockLayout, gameLayout } from "./layout.js";
import { C } from "./palette.js";
import { drawPrompt, focusInput, nope, onVoteNumber, overPrompt, tapPrompt, updatePrompt } from "./prompt.js";
import { readOptions, readState, readView, screenPhase } from "./read.js";
import { covered, drawScreen, hoverScreen, screenFits, tapScreen, updateScreen } from "./screens.js";
import { drawSeats, hoverSeat, onSeatPick, tapSeat, updateSeats } from "./seats.js";
import { unlockSound } from "./sound.js";
import { g, onPointer, resize, view } from "./stage.js";

const FRAME_MS = 1000 / 30;

let prev = null;
let queued = true;
let drawn = 0;
let L = null;

function inputMode(s, k, seat) {
  if (!s || !seat) return "off";
  if (s.phase === "clue" && !k.clues[seat.sid]) return "clue";
  if (s.phase === "vote") return "vote";
  if (s.phase === "guess" && k.role === "imposter") return "guess";
  return "off";
}

function scene() {
  const s = readState(wb.state);
  const k = readView(wb.view);
  const me = wb.me?.sid ?? "";
  const seat = s && s.phase !== "lobby" ? (s.seats.find((x) => x.sid === me && !x.gone) ?? null) : null;
  const mode = inputMode(s, k, seat);
  return { s, k, o: readOptions(wb.options), me, seat, mode, waiting: mode !== "off" && !(mode === "vote" && k.votes[me]), online: wb.online };
}

function arrange(sc) {
  const playing = !!sc.s && !screenPhase(sc.s);
  const n = sc.s?.seats.length ?? 0;
  resize(
    (w, h) => (playing ? !!gameLayout(w, h, n) : screenFits(sc, w, h)),
    (dw, dh, least, most) => (playing ? besideScale(dw, dh, n, least, most) : null),
  );
  if (!playing) L = null;
  else L = view.beside ? besideLayout(view.w, view.h, n, view.beside) : gameLayout(view.w, view.h, n, true);
}

function update() {
  queued = false;
  const sc = scene();
  arrange(sc);
  updateBar(sc);
  updateSeats(sc, prev, L);
  updateCard(sc, prev);
  updatePrompt(sc);
  updateScreen(sc, prev);
  prev = sc;
}

function dockFloor(width, height) {
  if (L.dockW) {
    rect(g, 0, 23, L.dockW - 2, height - 23, C.night);
    fringe(g, L.dockW - 2, 24, height - 24, C.night);
    return;
  }
  teeth(g, 0, L.dockY, width, C.night, true);
  rect(g, 0, L.dockY + 2, width, height - L.dockY - 2, C.night);
}

function draw(now) {
  const { width, height } = g.canvas;
  g.drawImage(cloth(width, height), 0, 0);
  if (L && !covered()) {
    const D = dockLayout(L, carded());
    drawSeats(g, L, now);
    drawBar(g, L, now);
    dockFloor(width, height);
    g.save();
    g.scale(L.zoom, L.zoom);
    drawCard(g, D, now);
    drawPrompt(g, D, L.zoom, now);
    g.restore();
  }
  drawScreen(g, view.w, view.h, now);
  drawFx(g, now);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (queued) update();
  if (now - drawn < FRAME_MS - 2) return;
  drawn = now;
  draw(now);
}

const onDock = (p) => ({ x: Math.floor(p.x / L.zoom), y: Math.floor(p.y / L.zoom) });

function schedule() {
  queued = true;
}

function vote(sid) {
  wb.send("vote", { sid });
  focusInput();
}

onSeatPick(vote);
onVoteNumber(vote);

wb.on("state", schedule);
wb.on("view", schedule);
wb.on("players", schedule);
wb.on("host", schedule);
wb.on("options", schedule);
wb.on("insets", schedule);
wb.event("nope", (d) => nope(d?.why));
wb.event("hurry", hurry);

onPointer(
  (p) => {
    if (covered()) tapScreen(p);
    else if (L) {
      const D = dockLayout(L, carded());
      const q = onDock(p);
      if (!tapCard(q, D) && !tapPrompt(q, D)) tapSeat(p);
    }
    focusInput();
  },
  (p) => {
    if (covered() || !L || !p) hoverSeat(null);
    if (covered()) return hoverScreen(p);
    if (!L || !p) return false;
    const D = dockLayout(L, carded());
    const q = onDock(p);
    return hoverSeat(p) || overCard(q, D) || overPrompt(q, D);
  },
);
window.addEventListener("resize", schedule);
document.addEventListener("pointerdown", unlockSound);
document.addEventListener("keydown", unlockSound);
requestAnimationFrame(frame);
