import { OUTCOMES, PHASES, type Outcome, type Phase } from "./shapes.js";
import { field } from "./util.js";

export type Saved = { phase: Phase; round: number; rounds: number; outcome: Outcome | null; counts: boolean; scores: Map<string, number> };

const whole = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);

const isPhase = (value: unknown): value is Phase => PHASES.some((phase) => phase === value);

export function readSaved(state: Record<string, unknown>): Saved | null {
  const phase = state.phase;
  const rounds = whole(state.rounds);
  if (!isPhase(phase) || !rounds || !Array.isArray(state.seats)) return null;
  const scores = new Map<string, number>();
  for (const seat of state.seats) {
    const sid = field(seat, "sid");
    if (typeof sid === "string") scores.set(sid, whole(field(seat, "score")));
  }
  return { phase, round: whole(state.round), rounds, outcome: OUTCOMES.find((outcome) => outcome === state.outcome) ?? null, counts: state.counts === true, scores };
}
