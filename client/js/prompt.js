import { NOPE, PLACEHOLDER, statusLines } from "./copy.js";
import { box, rect, steps } from "./draw.js";
import { C } from "./palette.js";
import { sfx } from "./sound.js";
import { RETURN } from "./sprites.js";
import { inside, view } from "./stage.js";
import { put, width, wrap } from "./text.js";

const PING_MS = 1200;
const PENDING_MS = 3000;
const FLASH_MS = 2200;
const SHAKE_MS = 60;
const SHAKE = [-3, 3, -2, 2, -1, 0];
const LINE = 10;
const KEY_W = 15;

const input = document.getElementById("input");
const spoken = document.getElementById("status");
let scene = null;
let mode = "off";
let lines = ["", ""];
let pending = "";
let pendingTimer = 0;
let flash = "";
let flashed = -Infinity;
let shaken = -Infinity;
let lastPing = 0;
let placed = "";
let vote = () => {};

export function onVoteNumber(fn) {
  vote = fn;
}

function settle(accepted) {
  if (!pending) return;
  if (!accepted && !input.value) input.value = pending;
  pending = "";
  clearTimeout(pendingTimer);
  if (accepted) sfx.send();
}

export function nope(why) {
  settle(false);
  flash = NOPE[why] ?? "Nope.";
  flashed = shaken = performance.now();
  sfx.nope();
}

function send() {
  const text = input.value.trim();
  if (!text || mode === "off" || pending) return;
  input.value = "";
  if (mode === "vote") {
    const seat = scene.s.seats[Number(text) - 1];
    if (!seat || seat.gone) return nope("seat");
    return vote(seat.sid);
  }
  pending = text;
  wb.submit(text);
  pendingTimer = setTimeout(() => settle(false), PENDING_MS);
}

input.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
  e.preventDefault();
  send();
});

input.addEventListener("input", () => {
  if (mode === "vote") {
    input.value = input.value.replace(/\D/g, "").slice(0, 2);
    const n = Number(input.value);
    if (n && n * 10 > scene.s.seats.length) send();
  } else if (mode !== "off" && input.value && Date.now() - lastPing > PING_MS) {
    lastPing = Date.now();
    wb.send("typing");
  }
});

document.addEventListener("keydown", (e) => {
  if (e.target === input || input.disabled || e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
  input.focus({ preventScroll: true });
});

export function focusInput() {
  if (!input.disabled) input.focus({ preventScroll: true });
}

export function updatePrompt(sc) {
  scene = sc;
  lines = sc.s ? statusLines(sc) : ["", ""];
  const dir = wb.direction();
  if (input.dir !== dir) input.dir = dir;
  const said = lines.join(" ").trim();
  if (spoken.textContent !== said) spoken.textContent = said;
  if (sc.mode === mode) return;
  settle(true);
  mode = sc.mode;
  input.value = "";
  input.disabled = mode === "off";
  input.placeholder = PLACEHOLDER[mode] ?? "";
  input.inputMode = mode === "vote" ? "numeric" : "text";
  focusInput();
}

const open = () => mode !== "off" && !!scene?.seat;

const keyRect = (e) => ({ x: e.x + e.w - KEY_W - 3, y: e.y, w: KEY_W + 3, h: e.h });

export const overPrompt = (p, D) => open() && inside(p, keyRect(D.entry));

export function tapPrompt(p, D) {
  if (!overPrompt(p, D)) return false;
  send();
  return true;
}

function place(e, zoom) {
  const css = view.css * zoom;
  const next = `${e.x},${e.y},${e.w},${e.h},${css},${view.top}`;
  if (next === placed) return;
  placed = next;
  input.style.left = `${e.x * css}px`;
  input.style.top = `${view.top + e.y * css}px`;
  input.style.width = `${(e.w - KEY_W - 3) * css}px`;
  input.style.height = `${e.h * css}px`;
}

function shout(text) {
  try {
    return text.toLocaleUpperCase(wb.language);
  } catch {
    return text.toUpperCase();
  }
}

function entry(g, e, now) {
  const x = e.x + (SHAKE[Math.floor((now - shaken) / SHAKE_MS)] ?? 0);
  box(g, x, e.y, e.w, e.h, C.paper, { lip: 2, shade: C.tan });
  box(g, x + e.w - KEY_W - 2, e.y + 2, KEY_W, e.h - 6, C.night, { lip: 1, shade: C.ink });
  g.drawImage(RETURN, x + e.w - KEY_W + 2, e.y + 5);
  const typed = pending || input.value;
  const room = e.w - KEY_W - 10;
  const text = typed ? shout(typed) : "";
  const wide = width(text);
  const over = Math.max(0, wide + 3 - room);
  const rtl = input.dir === "rtl";
  const left = rtl ? x + room + 3 - wide + over : x + 5 - over;
  g.save();
  g.beginPath();
  g.rect(x + 4, e.y + 1, room, e.h - 2);
  g.clip();
  if (text) put(g, text, left, e.y + 4, { color: pending ? C.sand : C.ink });
  else put(g, PLACEHOLDER[mode] ?? "", rtl ? x + room : x + 8, e.y + 4, { color: C.sand, align: rtl ? 1 : 0 });
  const before = text ? width(shout(typed.slice(0, input.selectionStart ?? typed.length))) + 1 : 0;
  const caret = rtl ? left + wide - before : left + before;
  if (!pending && document.activeElement === input && steps(now, 450) % 2 === 0) rect(g, caret, e.y + 3, 1, 9, C.ink);
  g.restore();
}

export function drawPrompt(g, D, zoom, now) {
  const say = D.say;
  const most = Math.max(2, Math.floor((say.h + 2) / LINE));
  const head = wrap(lines[0], say.w, {}, Math.min(2, most - 1));
  const flashing = now - flashed < FLASH_MS && open();
  const tail = wrap(flashing ? flash : lines[1], say.w, {}, Math.max(1, most - head.length));
  let y = say.y + 1;
  for (const line of head) {
    put(g, line, say.x, y, { color: C.paper });
    y += LINE;
  }
  y += 1;
  for (const line of tail) {
    put(g, line, say.x, y, { color: flashing ? C.red : C.sand });
    y += LINE;
  }
  if (!open()) return;
  entry(g, D.entry, now);
  place(D.entry, zoom);
}
