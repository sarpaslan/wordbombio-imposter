const STEP_MS = 1000 / 30;
const FALL = 0.00014;
const FADE_AT = 0.72;

const bits = [];

export function burst(x, y, colors, { count = 16, delay = 0, reach = 1 } = {}) {
  const born = performance.now() + delay;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
    const speed = (0.02 + Math.random() * 0.045) * reach;
    bits.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.03 * reach,
      fall: FALL,
      born,
      life: 520 + Math.random() * 420,
      color: colors[i % colors.length],
      size: Math.random() < 0.4 ? 2 : 1,
    });
  }
}

export function ember(x, y, color) {
  bits.push({ x, y, vx: (Math.random() - 0.3) * 0.03, vy: -0.012 - Math.random() * 0.02, fall: 0, born: performance.now(), life: 240 + Math.random() * 260, color, size: 1 });
}

export function drawFx(g, now) {
  for (let i = bits.length - 1; i >= 0; i--) {
    const bit = bits[i];
    const age = now - bit.born;
    if (age < 0) continue;
    if (age > bit.life) {
      bits.splice(i, 1);
      continue;
    }
    const step = Math.floor(age / STEP_MS);
    if (age > bit.life * FADE_AT && step % 2) continue;
    const t = step * STEP_MS;
    g.fillStyle = bit.color;
    g.fillRect(Math.round(bit.x + bit.vx * t), Math.round(bit.y + bit.vy * t + (bit.fall * t * t) / 2), bit.size, bit.size);
  }
}
