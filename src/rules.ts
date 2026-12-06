import type { Nope, Outcome } from "./shapes.js";
import { POINTS } from "./tuning.js";

export type Seat = {
  sid: string;
  name: string;
  score: number;
  gain: number;
  gone: boolean;
  clue: string | null;
  vote: string | null;
  typing: number;
};

export function foldLatin(word: string): string {
  return word.normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").normalize("NFC").toUpperCase();
}

export function clueProblem(clue: string, real: boolean, secret: string, knowsSecret: boolean, used: ReadonlySet<string>): Nope | null {
  if (!real) return "word";
  const folded = foldLatin(clue);
  if (knowsSecret && folded.includes(foldLatin(secret))) return "secret";
  if (used.has(folded)) return "used";
  return null;
}

export function accusedBy(seats: readonly Seat[]): string | null {
  const counts = new Map<string, number>();
  for (const seat of seats) if (!seat.gone && seat.vote) counts.set(seat.vote, (counts.get(seat.vote) ?? 0) + 1);
  let top: string | null = null;
  let most = 0;
  for (const [sid, n] of counts) {
    if (n > most) [top, most] = [sid, n];
    else if (n === most) top = null;
  }
  return top;
}

export function award(seats: readonly Seat[], imposter: string, outcome: Outcome): void {
  for (const seat of seats) {
    seat.gain = 0;
    if (outcome === "left" || seat.gone) continue;
    if (seat.sid === imposter) seat.gain = outcome === "escaped" ? POINTS.ESCAPE : outcome === "stole" ? POINTS.STEAL : 0;
    else seat.gain = (seat.vote === imposter ? POINTS.CATCH : 0) + (outcome === "busted" ? POINTS.CREW : 0);
    seat.score += seat.gain;
  }
}

export function ranking(seats: readonly Seat[]): Seat[] {
  return seats.filter((seat) => !seat.gone).sort((a, b) => b.score - a.score);
}
