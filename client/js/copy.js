const TOPICS = {
  musicalgenres: "music genres",
  periodic: "elements",
  ethnonyms: "nationalities",
  yoji: "yojijukugo",
};

export const topicName = (id) => (id === null ? "anything" : TOPICS[id] ?? id);

export const NOPE = {
  word: "Not in the dictionary.",
  secret: "Too close to the word. Try another.",
  used: "Already used this game.",
  self: "You can't vote for yourself.",
  seat: "No player with that number.",
};

export const LOBBY = {
  tagline: "One of you doesn't know the word.",
  steps: [
    "Everyone gets the same secret word. One player only gets the category.",
    "Type a one-word clue. All clues flip over at once.",
    "Vote out the imposter. If caught, they get one guess at the word.",
  ],
  points: "Vote for the imposter +1. Crew wins +1. Imposter escapes or steals +2.",
  wait: "Waiting for the host to start.",
  settings: ({ rounds, clue, vote }) => `${rounds} ${rounds === 1 ? "round" : "rounds"}, ${clue}s to clue, ${vote}s to vote.`,
  need: (min) => `Needs ${min} players to start.`,
};

export const SCREEN = {
  connecting: ["Connecting", ""],
  offline: ["The game host dropped.", "Hang tight, it usually comes back."],
  short: (min) => [`Needs at least ${min} players.`, "Ending this one."],
  final: "final scores",
  back: "Back to the room in a sec.",
};

function progress(s) {
  const live = s.seats.filter((seat) => !seat.gone);
  return `${live.filter((seat) => seat.done).length} of ${live.length} ${s.phase === "vote" ? "voted" : "in"}`;
}

export function statusLines(sc) {
  const { s, k, me } = sc;
  const name = (sid) => (sid === me ? "You" : s.seats.find((seat) => seat.sid === sid)?.name ?? "Someone");
  const imp = name(s.imposter);
  const topic = topicName(s.topic);
  const watching = k.role === "audience";
  switch (s.phase) {
    case "shuffle":
      return ["Shuffling...", `Round ${s.round} of ${s.rounds}`];
    case "deal":
      if (k.role === "imposter") return ["You're the imposter.", "Nobody knows. Blend in."];
      if (watching) return ["Dealing.", "You're watching. The secrets come out at the end of the round."];
      return ["Here's your word.", "Keep it secret. One of you doesn't have it."];
    case "clue":
      if (watching) return ["Clues are coming in.", progress(s)];
      if (k.clues[me]) return ["Clue locked in.", progress(s)];
      if (k.role === "imposter") return [`Give a clue that fits ${topic}.`, "Act like you know the word."];
      return ["Give a one-word clue.", "Prove you know it. Don't make it easy."];
    case "reveal":
      return ["Clues are in.", "Who doesn't fit?"];
    case "vote": {
      const mine = k.votes[me];
      if (watching || !sc.seat) return ["Voting.", progress(s)];
      if (mine) return [`You voted ${name(mine)}.`, `${progress(s)}. You can still switch.`];
      return ["Who's the imposter?", "Type their number or tap their card."];
    }
    case "verdict":
      if (!s.accused) return ["Tie. Nobody's out.", `${imp} ${s.imposter === me ? "were" : "was"} the imposter.`];
      if (s.accused === s.imposter) return [`${imp} got caught.`, "One guess at the word for a steal."];
      return [`${name(s.accused)} ${s.accused === me ? "weren't" : "wasn't"} it.`, `${imp} ${s.imposter === me ? "were" : "was"} the imposter.`];
    case "guess":
      if (s.imposter === me) return ["Guess the word.", `Category: ${topic}. Get it right to steal the round.`];
      return [`${imp} gets one guess.`, "Fingers crossed."];
    case "result":
      return resultLines(s, imp);
    default:
      return ["", ""];
  }
}

function resultLines(s, imp) {
  const word = `The word was ${s.word}.`;
  switch (s.outcome) {
    case "escaped":
      return [`${imp} got away with it.`, word];
    case "stole":
      return [`${imp} guessed ${s.guess}.`, "Round stolen."];
    case "busted":
      return [s.guess ? `${imp} guessed ${s.guess}.` : `${imp} ran out of time.`, `${word} Crew takes it.`];
    default:
      return ["The imposter left.", word];
  }
}

export function cardFace(sc) {
  const { s, k } = sc;
  if (k.role === "imposter") return { kicker: "you're the", big: "IMPOSTER", small: s.topic === null ? "No category. Wing it." : `category: ${topicName(s.topic)}`, short: s.topic === null ? "wing it" : topicName(s.topic) };
  if (k.role === "audience") {
    const imp = s.seats.find((seat) => seat.sid === k.imposter)?.name ?? "?";
    return { kicker: "watching", big: k.word ?? "?", small: k.imposter ? `imposter: ${imp}` : topicName(s.topic) };
  }
  return { kicker: "your word", big: k.word ?? "", small: topicName(s.topic) };
}

export const PLACEHOLDER = { clue: "your clue", vote: "type a number", guess: "your guess" };

export const PEEK = "tap to peek";

export const STAMP = { imposter: "IMPOSTER", crew: "CREW" };

export const BAR = { round: "round", topic: "category" };

export const YOU = "(you)";
