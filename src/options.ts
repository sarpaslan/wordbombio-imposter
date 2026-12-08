export const options = {
  rounds: { type: "number", label: "Rounds", min: 1, max: 10, default: 5 },
  clue: { type: "number", label: "Clue time (seconds)", min: 15, max: 120, step: 5, default: 45 },
  vote: { type: "number", label: "Vote time (seconds)", min: 15, max: 90, step: 5, default: 35 },
} as const;
