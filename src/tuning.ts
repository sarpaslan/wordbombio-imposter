export const PLAYERS_MIN = 2;

export const BOARD_MIN = { PLAYERS: 3, SIGNED_IN: 2 };

export const ROUNDS = { MIN: 3, MAX: 6 };

export const MS = {
  SHORT: 4000,
  DEAL: 4500,
  REVEAL_BASE: 2200,
  REVEAL_EACH: 400,
  VERDICT: 5500,
  GUESS: 20000,
  RESULT: 7000,
  FINAL: 9000,
  ALL_IN: 1200,
  HURRY: 10000,
  RETRY: 2000,
  END_RETRY: 3000,
  TYPING: 1000,
  TYPING_SHOW: 1700,
  NOPE: 400,
};

export const DEAL_TRIES = 3;

export const POINTS = { CATCH: 1, CREW: 1, ESCAPE: 2, STEAL: 2 };

export const TOPICS = {
  MIN_SIZE: 30,
  TRIES: 3,
  SKIP: new Set(["interjections", "adverbs", "letters"]),
  LENGTH: [3, 12] as [number, number],
};
