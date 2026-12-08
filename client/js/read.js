const PHASES = ["lobby", "short", "shuffle", "deal", "clue", "reveal", "vote", "verdict", "guess", "result", "final"];
const OUTCOMES = ["escaped", "stole", "busted", "left"];
const ROLES = ["crew", "imposter", "audience"];
const SEATS_MAX = 64;
const TEXT_MAX = 64;

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v, max = TEXT_MAX) => (typeof v === "string" && v ? v.slice(0, max) : null);
const whole = (v) => (Number.isFinite(v) ? Math.round(v) : 0);

function sidMap(v) {
  const out = {};
  if (!isObject(v)) return out;
  for (const [key, value] of Object.entries(v)) if (typeof value === "string") out[key] = value.slice(0, TEXT_MAX);
  return out;
}

function seat(v) {
  return {
    sid: v.sid,
    name: text(v.name, 32) ?? "Player",
    score: whole(v.score),
    gain: whole(v.gain),
    done: v.done === true,
    clue: text(v.clue),
    gone: v.gone === true,
    typing: whole(v.typing),
  };
}

export function readState(raw) {
  if (!isObject(raw) || !PHASES.includes(raw.phase)) return null;
  const seats = Array.isArray(raw.seats) ? raw.seats.filter((v) => isObject(v) && typeof v.sid === "string").slice(0, SEATS_MAX) : [];
  return {
    phase: raw.phase,
    round: whole(raw.round),
    rounds: whole(raw.rounds),
    ends: whole(raw.ends),
    span: whole(raw.span),
    topic: text(raw.topic, 40),
    seats: seats.map(seat),
    votes: sidMap(raw.votes),
    accused: text(raw.accused),
    imposter: text(raw.imposter),
    word: text(raw.word),
    guess: text(raw.guess),
    outcome: OUTCOMES.includes(raw.outcome) ? raw.outcome : null,
    min: whole(raw.min) || 2,
  };
}

export function readView(raw) {
  const v = isObject(raw) ? raw : {};
  return {
    role: ROLES.includes(v.role) ? v.role : null,
    word: text(v.word),
    imposter: text(v.imposter),
    clues: sidMap(v.clues),
    votes: sidMap(v.votes),
  };
}

export function readOptions(raw) {
  const { rounds, clue, vote } = isObject(raw) ? raw : {};
  return typeof rounds === "string" && [clue, vote].every(Number.isFinite) ? { rounds, clue, vote } : null;
}

const at = (phase) => PHASES.indexOf(phase);

export const reached = (s, phase) => !!s && at(s.phase) >= at(phase) && s.phase !== "final";

export const entered = (sc, prev, phase) => !!prev?.s && sc.s?.phase === phase && prev.s.phase !== phase;

export const screenPhase = (s) => !s || s.phase === "lobby" || s.phase === "short" || s.phase === "final";
