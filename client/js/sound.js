let ctx = null;
let out = null;
let noise = null;
let level = wb.volume;

wb.on("volume", (volume) => {
  level = volume;
  if (out) out.gain.setTargetAtTime(level, ctx.currentTime, 0.02);
});

export function unlockSound() {
  if (!ctx && window.AudioContext) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = level;
    out.connect(ctx.destination);
  }
  if (ctx && ctx.state === "suspended") ctx.resume();
}

function envelope(at, dur, peak) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(out);
  return g;
}

function tone(freq, { to = freq, type = "sine", dur = 0.12, gain = 0.1, delay = 0 } = {}) {
  if (!ctx || !level) return;
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + dur);
  osc.connect(envelope(at, dur, gain));
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

function hiss({ dur = 0.07, freq = 2600, gain = 0.22, delay = 0 } = {}) {
  if (!ctx || !level) return;
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const at = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  src.buffer = noise;
  band.type = "bandpass";
  band.frequency.value = freq;
  band.Q.value = 0.9;
  src.connect(band).connect(envelope(at, dur, gain));
  src.start(at);
  src.stop(at + dur + 0.02);
}

export const sfx = {
  flip: (delay = 0) => {
    hiss({ delay });
    tone(900, { to: 1400, dur: 0.05, gain: 0.03, type: "triangle", delay });
  },
  deal: () => {
    hiss({ freq: 1800, dur: 0.12, gain: 0.15 });
    hiss({ delay: 0.45 });
  },
  tick: () => tone(1250, { dur: 0.045, gain: 0.05, type: "square" }),
  pop: () => tone(380, { to: 920, dur: 0.11, gain: 0.12 }),
  send: () => {
    tone(660, { dur: 0.09, gain: 0.07, type: "triangle" });
    tone(990, { dur: 0.12, gain: 0.07, type: "triangle", delay: 0.07 });
  },
  nope: () => tone(190, { to: 120, dur: 0.2, gain: 0.08, type: "square" }),
  hurry: () => {
    tone(880, { dur: 0.06, gain: 0.06, type: "square" });
    tone(880, { dur: 0.06, gain: 0.06, type: "square", delay: 0.12 });
  },
  stamp: (delay = 0) => {
    tone(140, { to: 50, dur: 0.22, gain: 0.25, delay });
    hiss({ freq: 600, dur: 0.1, gain: 0.2, delay });
  },
  chime: (delay = 0) => [523, 659, 784, 1047].forEach((f, i) => tone(f, { dur: 0.35, gain: 0.06, type: "triangle", delay: delay + i * 0.08 })),
  sour: (delay = 0) => [392, 311].forEach((f, i) => tone(f, { dur: 0.4, gain: 0.07, type: "triangle", delay: delay + i * 0.16 })),
};
