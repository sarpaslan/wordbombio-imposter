import type { Game } from "./match.js";
import { PHASES } from "./shapes.js";
import type { Table } from "./table.js";

export function readSaved(game: Game): Table | null {
  const s = game.state;
  if (!PHASES.includes(s.phase) || !s.rounds || !Array.isArray(s.seats)) return null;
  const views = new Map([...game.players.keys()].map((sid) => [sid, game.view(sid)]));
  const word = s.word ?? [...views.values()].find((view) => view.role === "crew")?.word;
  const holder = [...views].find(([, view]) => view.role === "imposter");
  return {
    phase: s.phase,
    ends: s.ends,
    span: s.span,
    round: s.round,
    rounds: s.rounds,
    seats: s.seats.map((seat) => {
      const view = views.get(seat.sid);
      return {
        sid: seat.sid,
        name: seat.name,
        score: seat.score,
        gain: seat.gain,
        gone: seat.gone,
        clue: seat.clue ?? view?.clues?.[seat.sid] ?? null,
        vote: s.votes[seat.sid] ?? view?.votes?.[seat.sid] ?? null,
        typing: seat.typing,
      };
    }),
    secret: word ? { word, topic: s.topic } : null,
    imposter: s.imposter ?? holder?.[0] ?? null,
    accused: s.accused,
    guess: s.guess,
    outcome: s.outcome,
    counts: s.counts,
    crewWins: s.crewWins ?? 0,
  };
}
