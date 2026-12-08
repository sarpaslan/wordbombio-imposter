export const options = {
  rounds: { type: "choice", label: "Rounds", choices: [{ value: "auto", label: "One per player, 3 to 6" }, "3", "5", "8"] },
  clue: { type: "number", label: "Clue time (seconds)", min: 15, max: 120, step: 5, default: 45 },
  vote: { type: "number", label: "Vote time (seconds)", min: 15, max: 90, step: 5, default: 35 },
} as const;
