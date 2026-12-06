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
  return { W, narrow, dockY: H - deep, seats };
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

export function dockLayout(L, carded) {
  const wide = Math.min(L.W, DOCK_MOST);
  const left = Math.floor((L.W - wide) / 2) + 5;
  const right = left + wide - 10;
  const top = L.dockY + 8;
  const size = L.narrow ? { w: 84, h: 54 } : { w: 100, h: 58 };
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
