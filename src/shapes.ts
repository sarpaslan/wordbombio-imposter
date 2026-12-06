export const PHASES = ["lobby", "short", "shuffle", "deal", "clue", "reveal", "vote", "verdict", "guess", "result", "final"] as const;

export type Phase = (typeof PHASES)[number];

export type Outcome = "escaped" | "stole" | "busted" | "left";

export type Nope = "word" | "secret" | "used" | "self";

export type SeatState = {
  sid: string;
  name: string;
  score: number;
  gain: number;
  done: boolean;
  clue: string | null;
  gone: boolean;
  typing: number;
};

export type TableState = {
  phase: Phase;
  round: number;
  rounds: number;
  ends: number;
  span: number;
  topic: string | null;
  seats: SeatState[];
  votes: Record<string, string>;
  accused: string | null;
  imposter: string | null;
  word: string | null;
  guess: string | null;
  outcome: Outcome | null;
  min: number;
};

export type Role = "crew" | "imposter" | "audience";

export type Knowledge = {
  role: Role | null;
  word: string | null;
  imposter: string | null;
  clues: Record<string, string>;
  votes: Record<string, string>;
};
