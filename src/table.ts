import type { Seat } from "./rules.js";
import { PHASES, type Knowledge, type Outcome, type Phase, type TableState } from "./shapes.js";

export type Secret = { word: string; topic: string | null };

export type Table = {
  phase: Phase;
  ends: number;
  span: number;
  round: number;
  rounds: number;
  seats: Seat[];
  secret: Secret | null;
  imposter: string | null;
  accused: string | null;
  guess: string | null;
  outcome: Outcome | null;
  counts: boolean;
  crewWins: number;
};

export function emptyTable(): Table {
  return { phase: "lobby", ends: 0, span: 0, round: 0, rounds: 0, seats: [], secret: null, imposter: null, accused: null, guess: null, outcome: null, counts: false, crewWins: 0 };
}

const reached = (t: Table, phase: Phase) => PHASES.indexOf(t.phase) >= PHASES.indexOf(phase);

const dealt = (t: Table) => t.secret !== null && reached(t, "deal") && t.phase !== "final";

function done(t: Table, seat: Seat): boolean {
  if (t.phase === "clue") return seat.clue !== null;
  if (t.phase === "vote") return seat.vote !== null;
  return false;
}

function entries(seats: readonly Seat[], pick: (seat: Seat) => string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const seat of seats) {
    const value = pick(seat);
    if (value !== null) out[seat.sid] = value;
  }
  return out;
}

export function publicState(t: Table, min: number): TableState {
  const cluesOut = reached(t, "reveal");
  const votesOut = reached(t, "verdict");
  return {
    phase: t.phase,
    round: t.round,
    rounds: t.rounds,
    ends: t.ends,
    span: t.span,
    topic: dealt(t) ? (t.secret?.topic ?? null) : null,
    seats: t.seats.map((seat) => ({
      sid: seat.sid,
      name: seat.name,
      score: seat.score,
      gain: seat.gain,
      done: done(t, seat),
      clue: cluesOut ? seat.clue : null,
      gone: seat.gone,
      typing: seat.typing,
    })),
    votes: votesOut ? entries(t.seats, (seat) => seat.vote) : {},
    accused: votesOut ? t.accused : null,
    imposter: votesOut ? t.imposter : null,
    word: reached(t, "result") ? (t.secret?.word ?? null) : null,
    guess: t.guess,
    outcome: t.outcome,
    counts: t.counts,
    crewWins: t.crewWins,
    min,
  };
}

export function knowledgeOf(t: Table, sid: string): Knowledge {
  if (!dealt(t) || !t.secret) return { role: null, word: null, imposter: null, clues: {}, votes: {} };
  const seat = t.seats.find((s) => s.sid === sid && !s.gone);
  if (!seat) {
    const out = reached(t, "verdict");
    return {
      role: "audience",
      word: reached(t, "result") ? t.secret.word : null,
      imposter: out ? t.imposter : null,
      clues: out ? entries(t.seats, (s) => s.clue) : {},
      votes: out ? entries(t.seats, (s) => s.vote) : {},
    };
  }
  const imposter = seat.sid === t.imposter;
  return {
    role: imposter ? "imposter" : "crew",
    word: imposter ? null : t.secret.word,
    imposter: imposter ? seat.sid : null,
    clues: entries([seat], (s) => s.clue),
    votes: entries([seat], (s) => s.vote),
  };
}
