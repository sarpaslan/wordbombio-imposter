const SEATS = {
  l: { w: 64, h: 78, face: 24, head: 5, clue: 20, gap: 4 },
  m: { w: 56, h: 72, face: 20, head: 5, clue: 18, gap: 4 },
  s: { w: 46, h: 61, face: 16, head: 4, clue: 16, gap: 3 },
};

const BAR = 26;
const NARROW = 300;
const ROW_GAP = 5;
const EDGE = 4;
const HEADROOM = 7;
const DOCK_MOST = 440;
const ENTRY_H = 17;
const ENTRY_MOST = 240;
const CARD_W = 100;
const CARD_H = 58;
const BESIDE_W = 220;
const BESIDE_MOST = 300;
const BESIDE_H = CARD_H + 8;

function grid(n, area, forced) {
  for (const key of ["l", "m", "s"]) {
    const size = SEATS[key];
    const most = Math.max(1, Math.floor((area.w - EDGE * 2 + size.gap) / (size.w + size.gap)));
    const rows = Math.max(1, Math.ceil(n / most));
    const cols = Math.max(1, Math.ceil(n / rows));
    const h = rows * size.h + (rows - 1) * ROW_GAP;
    const w = cols * size.w + (cols - 1) * size.gap;
    if ((h <= area.h - HEADROOM - 2 && w <= area.w - EDGE * 2) || (forced && key === "s")) return { key, size, cols, rows, h, n, area };
  }
  return null;
}

export function gameLayout(W, H, n, forced = false) {
  const narrow = W < NARROW;
  const deep = narrow ? 90 : 71;
  const table = { x: 0, y: BAR, w: W, h: H - BAR - deep };
  const seats = grid(n, table, forced);
  if (!seats) return null;
  return { W, narrow, zoom: 1, dockY: H - deep, seats };
}

export function besideLayout(W, H, n, zoom) {
  const table = { x: BESIDE_W * zoom, y: BAR, w: W - BESIDE_W * zoom, h: H - BAR };
  if (table.h < BESIDE_H * zoom) return null;
  const seats = grid(n, table);
  if (!seats) return null;
  const { size, cols } = seats;
  const dockW = Math.min(BESIDE_MOST * zoom, W - EDGE * 2 - cols * (size.w + size.gap) + size.gap);
  table.x = dockW;
  table.w = W - dockW;
  return { W, H, zoom, dockW, seats };
}

export function besideScale(dw, dh, n, least, most) {
  const fits = (k, zoom) => !!besideLayout(Math.floor(dw / k), Math.floor(dh / k), n, zoom);
  let k = Math.min(most, Math.floor(dh / (BAR + BESIDE_H)));
  while (k > least && !fits(k, 1)) k--;
  if (k < least) return null;
  let zoom = Math.floor(most / k);
  while (zoom > 1 && !fits(k, zoom)) zoom--;
  return k > least || zoom > 1 ? { k, zoom } : null;
}

export function seatRect(seats, i) {
  const { size, cols, rows, n, area } = seats;
  const row = Math.floor(i / cols);
  const inRow = row === rows - 1 ? n - row * cols : cols;
  const rowW = inRow * size.w + (inRow - 1) * size.gap;
  return {
    x: area.x + Math.floor((area.w - rowW) / 2) + (i % cols) * (size.w + size.gap),
    y: area.y + Math.max(HEADROOM, Math.floor((area.h - seats.h) / 2) + 3) + row * (size.h + ROW_GAP),
    w: size.w,
    h: size.h,
  };
}

function besideDock(L, carded) {
  const right = Math.floor(L.dockW / L.zoom) - 5;
  const top = Math.ceil((BAR + (L.H - BAR - CARD_H * L.zoom) / 2) / L.zoom);
  const from = carded ? CARD_W + 12 : 5;
  return {
    card: { x: 5, y: top, w: CARD_W, h: CARD_H },
    entry: { x: from, y: top + CARD_H - ENTRY_H, w: right - from, h: ENTRY_H },
    say: { x: from, y: top, w: right - from, h: CARD_H - ENTRY_H - 4 },
  };
}

export function dockLayout(L, carded) {
  if (L.dockW) return besideDock(L, carded);
  const wide = Math.min(L.W, DOCK_MOST);
  const left = Math.floor((L.W - wide) / 2) + 5;
  const right = left + wide - 10;
  const top = L.dockY + 8;
  const size = L.narrow ? { w: 84, h: 54 } : { w: CARD_W, h: CARD_H };
  const card = { x: left, y: top, w: size.w, h: size.h };
  const from = carded ? card.x + card.w + 7 : left;
  if (L.narrow) {
    return { card, entry: { x: left, y: top + size.h + 5, w: right - left, h: ENTRY_H }, say: { x: from, y: top, w: right - from, h: size.h } };
  }
  return {
    card,
    entry: { x: from, y: top + size.h - ENTRY_H, w: Math.min(right - from, ENTRY_MOST), h: ENTRY_H },
    say: { x: from, y: top, w: right - from, h: size.h - ENTRY_H - 4 },
  };
}
