import assert from "node:assert/strict";
import { test } from "node:test";
import { WordBombError, type OptionValues } from "@wordbombio/sdk";
import { createTestGame, createTestWords, type TestGame, type TestPlayer, type TestWords } from "@wordbombio/sdk/testing";
import { SecretDeck } from "../src/deck.js";
import { Match, type Game } from "../src/match.js";
import { options } from "../src/options.js";
import type { Knowledge, Phase, TableState } from "../src/shapes.js";
import type { Scores } from "../src/standings.js";

type Table = TestGame<TableState, Knowledge, typeof options>;

const fruits = () =>
  createTestWords({
    info: () => ({ words: 1000, letters: [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"], hypo: false, categories: [{ id: "fruits", size: 120 }] }),
    pick: ({ exclude }) => ["MANGO", "PEACH", "APPLE"].find((word) => !exclude.includes(word)) ?? null,
  });

type Saved = { board: string; user: string; points: number };

function standings(): { saved: Saved[]; scores: Scores } {
  const saved: Saved[] = [];
  return {
    saved,
    scores: {
      submit: (board, player, points) => {
        saved.push({ board, user: typeof player === "string" ? player : player.userId, points });
        return Promise.resolve("saved");
      },
    },
  };
}

function table(players: TestPlayer[], values: Partial<OptionValues<typeof options>> = {}, words: TestWords = fruits(), scores: Scores = standings().scores): Table {
  const deck = new SecretDeck(words);
  return createTestGame((game: Game) => new Match(game, deck, scores), { players, options: { defs: options, values }, words });
}

function restarted(state: TableState, players: TestPlayer[], scores: Scores, views: Record<string, Knowledge> = {}): Table {
  const deck = new SecretDeck(fruits());
  return createTestGame(
    (game: Game) => {
      Object.defineProperty(game, "resumed", { value: true });
      game.state = state;
      for (const [sid, view] of Object.entries(views)) game.view(sid, view);
      return new Match(game, deck, scores);
    },
    { players, started: true, options: { defs: options } },
  );
}

const three = [{ name: "Ann" }, { name: "Bob" }, { name: "Cy" }];

async function reach(t: Table, phase: Phase): Promise<void> {
  for (let waited = 0; t.game.state.phase !== phase && waited < 600_000; waited += 100) {
    await t.settle();
    t.advance(100);
  }
  assert.equal(t.game.state.phase, phase);
}

async function wait(t: Table, ms: number): Promise<void> {
  for (let waited = 0; waited < ms; waited += 100) {
    await t.settle();
    t.advance(100);
  }
}

function roles(t: Table): { liar: string; crew: string[] } {
  const seated = t.game.state.seats.filter((seat) => !seat.gone).map((seat) => seat.sid);
  const liar = seated.find((sid) => t.view(sid)?.role === "imposter");
  assert.ok(liar);
  return { liar, crew: seated.filter((sid) => sid !== liar) };
}

const nopes = (t: Table) => t.events.filter((event) => event.name === "nope");

test("a full match: the imposter caught and busted, then two quiet rounds the imposters escape, and everyone's points on the results screen", async () => {
  const t = table(three);
  t.start();
  await reach(t, "clue");
  const { liar, crew } = roles(t);
  assert.equal(t.game.state.rounds, 3);
  assert.equal(t.game.state.topic, "fruits");

  t.submit(crew[0], "tropical");
  t.submit(crew[1], "yellow");
  t.submit(liar, "sweet");
  await reach(t, "reveal");
  const clues = Object.fromEntries(t.game.state.seats.map((seat) => [seat.sid, seat.clue]));
  assert.deepEqual(clues, { [crew[0]]: "TROPICAL", [crew[1]]: "YELLOW", [liar]: "SWEET" });

  await reach(t, "vote");
  for (const sid of crew) t.input(sid, "vote", { sid: liar });
  t.input(liar, "vote", { sid: crew[0] });
  await reach(t, "guess");
  assert.equal(t.game.state.accused, liar);
  assert.equal(t.game.state.imposter, liar);

  t.submit(liar, "apple");
  assert.equal(t.game.state.phase, "result");
  assert.equal(t.game.state.outcome, "busted");
  assert.equal(t.game.state.word, "MANGO");
  assert.deepEqual(t.game.details, [{ label: "Rounds the crew won", value: "1 of 1" }]);

  await reach(t, "final");
  assert.equal(t.game.state.round, 3);
  assert.deepEqual(t.game.details, [{ label: "Rounds the crew won", value: "1 of 3" }]);
  await reach(t, "lobby");
  assert.deepEqual(t.result, { ranking: [...crew, liar], scores: { [crew[0]]: 4, [crew[1]]: 4, [liar]: 0 } });
  assert.deepEqual(t.errors, []);
});

test("the imposter's card has the category and no word, and spectators learn the word and the imposter only when the round is over", async () => {
  const t = table([...three, { name: "Dee", spectating: true }]);
  t.start();
  await reach(t, "deal");
  const { liar, crew } = roles(t);

  assert.deepEqual(t.view(liar), { role: "imposter", word: null, imposter: liar, clues: {}, votes: {} });
  for (const sid of crew) assert.deepEqual(t.view(sid), { role: "crew", word: "MANGO", imposter: null, clues: {}, votes: {} });
  assert.deepEqual(t.view("s4"), { role: "audience", word: null, imposter: null, clues: {}, votes: {} });
  assert.equal(t.game.state.topic, "fruits");
  assert.equal(t.game.state.word, null);
  assert.equal(t.game.state.imposter, null);

  await reach(t, "vote");
  assert.deepEqual(t.view("s4"), { role: "audience", word: null, imposter: null, clues: {}, votes: {} });

  await reach(t, "result");
  assert.deepEqual(t.view("s4"), { role: "audience", word: "MANGO", imposter: liar, clues: {}, votes: {} });
});

test("a match is one round per player by default, and the host's options set the rounds and how long clues and votes last", async () => {
  const t = table([...three, { name: "Dee" }]);
  t.start();
  assert.equal(t.game.state.rounds, 4);
  t.stop();

  t.setOptions({ rounds: "8", clue: 20, vote: 15 });
  t.start();
  await reach(t, "clue");
  assert.equal(t.game.state.rounds, 8);
  assert.equal(t.game.state.span, 20_000);

  await reach(t, "vote");
  assert.equal(t.game.state.span, 15_000);

  await reach(t, "result");
  await reach(t, "clue");
  assert.equal(t.game.state.round, 2);
});

test("a later round deals a new word and refuses a clue from an earlier round, and the crew can't say the word", async () => {
  const words = fruits();
  const t = table(three, {}, words);
  t.start();
  await reach(t, "clue");
  const first = roles(t);
  t.submit(first.crew[0], "Mangoes");
  t.submit(first.crew[0], "tropical");
  assert.deepEqual(nopes(t), [{ name: "nope", data: { why: "secret" }, to: [first.crew[0]] }]);

  await reach(t, "result");
  await reach(t, "clue");
  const picks = words.calls.flatMap((call) => (call.op === "pick" ? [call.query] : []));
  assert.deepEqual(picks.at(-1)?.exclude, ["MANGO"]);
  assert.equal(t.view(roles(t).crew[0])?.word, "PEACH");

  t.submit("s1", "tropical");
  assert.deepEqual(nopes(t).slice(1), [{ name: "nope", data: { why: "used" }, to: ["s1"] }]);
});

test("a clue has to be a word, and a word missing only its accents counts", async () => {
  const t = table(three);
  t.start();
  await reach(t, "clue");
  t.submit("s1", "zzxq", { valid: false });
  assert.deepEqual(nopes(t), [{ name: "nope", data: { why: "word" }, to: ["s1"] }]);
  assert.equal(t.view("s1")?.clues.s1, undefined);
  for (let i = 0; i < 20; i++) t.submit("s1", "zzxq", { valid: false });
  assert.equal(nopes(t).length, 1);

  t.submit("s1", "creme", { valid: false, folded: true });
  assert.equal(t.view("s1")?.clues.s1, "CREME");
});

test("a match where the Words API sends no word ends with no results", async () => {
  const t = table(three, {}, createTestWords({ pick: () => null }));
  t.start();
  await reach(t, "lobby");
  assert.equal(t.result, "aborted");
});

test("a match with too few players says so and aborts", async () => {
  const t = table([{ name: "Ann" }]);
  t.start();
  assert.equal(t.game.state.phase, "short");
  await reach(t, "lobby");
  assert.equal(t.result, "aborted");
});

test("the imposter leaving ends the round with no points, and players who left aren't ranked", async () => {
  const t = table(three);
  t.start();
  await reach(t, "clue");
  const { liar, crew } = roles(t);
  t.submit(crew[0], "tropical");
  t.leave(liar);
  assert.equal(t.game.state.phase, "result");
  assert.equal(t.game.state.outcome, "left");
  assert.ok(t.game.state.seats.every((seat) => seat.gain === 0));

  await reach(t, "lobby");
  assert.ok(t.result && t.result !== "aborted");
  assert.deepEqual(t.result.ranking, crew);
});

test("a leave that drops the table below two players ends the match and ranks who stayed", async () => {
  const t = table([{ name: "Ann" }, { name: "Bob" }]);
  t.start();
  await reach(t, "vote");
  const { liar, crew } = roles(t);
  t.leave(crew[0]);
  assert.equal(t.game.state.phase, "final");

  await reach(t, "lobby");
  assert.deepEqual(t.result, { ranking: [liar], scores: { [liar]: 0 } });
});

test("a player who joins mid-game watches the round and gets a seat when the next one is dealt", async () => {
  const t = table(three);
  t.start();
  await reach(t, "clue");
  const late = t.join({ name: "Dee" });
  assert.equal(t.game.state.seats.length, 3);
  assert.equal(t.view(late.sid)?.role, "audience");

  await reach(t, "result");
  await reach(t, "deal");
  assert.equal(t.game.state.round, 2);
  const seat = t.game.state.seats.find((s) => s.sid === late.sid);
  assert.equal(seat?.score, 0);
  assert.notEqual(t.view(late.sid)?.role, "audience");
  assert.deepEqual(t.errors, []);
});

test("a player who stops spectating mid-game is seated again with their points at the next round", async () => {
  const t = table(three);
  t.start();
  await reach(t, "clue");
  const { crew } = roles(t);
  t.change(crew[0], { spectating: true });
  assert.equal(t.game.state.seats.find((s) => s.sid === crew[0])?.gone, true);
  t.change(crew[0], { spectating: false });
  assert.equal(t.view(crew[0])?.role, "audience");

  await reach(t, "result");
  await reach(t, "deal");
  const back = t.game.state.seats.find((s) => s.sid === crew[0]);
  assert.equal(back?.gone, false);
  assert.notEqual(t.view(crew[0])?.role, "audience");
});

test("spectators can take a seat until the last round starts, and again once the match is over", async () => {
  const t = table([...three, { name: "Dee", spectating: true }, { name: "Eve", spectating: true }]);
  t.start();
  await reach(t, "clue");
  t.change("s4", { spectating: false });
  await reach(t, "result");
  await reach(t, "clue");
  assert.equal(t.game.state.seats.length, 4);
  assert.equal(t.game.lateJoin, true);

  await reach(t, "result");
  await reach(t, "clue");
  assert.equal(t.game.state.round, t.game.state.rounds);
  assert.throws(() => t.change("s5", { spectating: false }), { code: "INVALID" });

  await reach(t, "lobby");
  t.change("s5", { spectating: false });
  assert.equal(t.game.state.seats.length, 5);
  assert.deepEqual(t.errors, []);
});

test("ending the match is tried again after a TIMEOUT", async (ctx) => {
  ctx.mock.method(console, "error", () => {});
  const t = table([{ name: "Ann" }, { name: "Bob" }]);
  const end = t.game.end.bind(t.game);
  let calls = 0;
  t.game.end = (result) => (++calls === 1 ? Promise.reject(new WordBombError("TIMEOUT", "no answer")) : end(result));
  t.start();
  await reach(t, "clue");
  t.leave("s1");

  await reach(t, "lobby");
  assert.equal(calls, 2);
  assert.deepEqual(t.result, { ranking: ["s2"], scores: { s2: 0 } });
});

test("a match played to the end adds each player's points to the leaderboard once, after the results are in", async (ctx) => {
  ctx.mock.method(console, "error", () => {});
  const { saved, scores } = standings();
  const t = table(three, {}, fruits(), scores);
  const end = t.game.end.bind(t.game);
  let calls = 0;
  t.game.end = (result) => (++calls === 1 ? Promise.reject(new WordBombError("TIMEOUT", "no answer")) : end(result));
  t.start();
  await reach(t, "clue");
  const { liar, crew } = roles(t);
  await reach(t, "vote");
  for (const sid of crew) t.input(sid, "vote", { sid: liar });
  await reach(t, "final");
  const points = new Map(t.game.state.seats.map((seat) => [t.game.players.get(seat.sid)?.userId, seat.score]));
  await wait(t, 9_000);
  assert.equal(calls, 1);
  assert.deepEqual(saved, []);

  await reach(t, "lobby");
  await wait(t, 10_000);
  assert.equal(calls, 2);
  assert.ok(saved.length > 0);
  assert.ok(saved.every(({ board }) => board === "points"));
  assert.deepEqual(new Map(saved.map(({ user, points }) => [user, points])), new Map([...points].filter(([, score]) => score > 0)));
  assert.equal(new Set(saved.map(({ user }) => user)).size, saved.length);
});

test("a player leaving on the final scores doesn't cost the others their leaderboard points", async () => {
  const { saved, scores } = standings();
  const t = table(three, {}, fruits(), scores);
  t.start();
  await reach(t, "final");
  const stayed = t.game.state.seats.filter((seat) => seat.sid !== "s1" && seat.score > 0);
  t.leave("s1");
  await reach(t, "lobby");
  assert.ok(stayed.length > 0);
  assert.deepEqual(saved.map(({ points }) => points), stayed.map((seat) => seat.score));
  assert.ok(saved.every(({ user }) => user !== "u1"));
});

test("stopped, abandoned and two player matches add nothing to the leaderboard", async () => {
  const { saved, scores } = standings();
  const stopped = table(three, {}, fruits(), scores);
  stopped.start();
  await reach(stopped, "final");
  stopped.stop();
  await wait(stopped, 20_000);

  const abandoned = table(three, {}, fruits(), scores);
  abandoned.start();
  for (const phase of ["result", "clue", "result", "clue"] as const) await reach(abandoned, phase);
  assert.equal(abandoned.game.state.round, abandoned.game.state.rounds);
  assert.ok(abandoned.game.state.seats.some((seat) => seat.score > 0));
  const { liar, crew } = roles(abandoned);
  abandoned.leave(crew[0]);
  abandoned.leave(crew[1]);
  await reach(abandoned, "lobby");
  assert.ok(abandoned.result && abandoned.result !== "aborted");
  assert.deepEqual(abandoned.result.ranking, [liar]);

  const pair = table([{ name: "Ann" }, { name: "Bob" }], {}, fruits(), scores);
  pair.start();
  await reach(pair, "lobby");
  assert.ok(pair.result && pair.result !== "aborted");
  assert.ok(Object.values(pair.result.scores ?? {}).some((score) => score > 0));
  assert.deepEqual(saved, []);
});

test("a match counts for the leaderboard with 3 different players, 2 of them signed in", async () => {
  const { saved, scores } = standings();
  const guest = true;
  const farm = table([{ name: "Ann" }, { name: "Bob", guest }, { name: "Cy", guest }], {}, fruits(), scores);
  farm.start();
  await reach(farm, "lobby");
  assert.ok(farm.result && farm.result !== "aborted");
  assert.deepEqual(saved, []);

  const honest = table([{ name: "Ann" }, { name: "Bob" }, { name: "Cy", guest }], {}, fruits(), scores);
  honest.start();
  await reach(honest, "lobby");
  assert.ok(saved.some(({ user }) => user === "u1"));
});

test("players from the last match don't help the next one in the room count", async () => {
  const { saved, scores } = standings();
  const t = table(three, {}, fruits(), scores);
  t.start();
  await reach(t, "lobby");
  assert.ok(saved.length > 0);
  saved.length = 0;

  t.leave("s3");
  t.start();
  await reach(t, "final");
  assert.ok(t.game.state.seats.some((seat) => seat.score > 0));
  await reach(t, "lobby");
  assert.ok(t.result && t.result !== "aborted");
  assert.equal(t.result.ranking.length, 2);
  assert.deepEqual(saved, []);
});

test("the same account coming back in a new seat doesn't count as another player", async () => {
  const { saved, scores } = standings();
  const deck = new SecretDeck(fruits());
  const t = createTestGame(
    (game: Game) => {
      const players = game.players;
      Object.defineProperty(game, "players", { get: () => new Map([...players].map(([sid, player]) => [sid, { ...player, userId: player.name }])) });
      return new Match(game, deck, scores);
    },
    { players: [{ name: "Ann" }, { name: "Bob", guest: true }, { name: "Cy", guest: true }], options: { defs: options } },
  );
  t.start();
  await reach(t, "clue");
  t.leave("s1");
  t.join({ name: "Ann" });
  await reach(t, "result");
  await reach(t, "deal");
  assert.equal(t.game.state.seats.length, 4);
  await reach(t, "lobby");
  assert.ok(t.result && t.result !== "aborted");
  assert.deepEqual(saved, []);
});

test("a match that had enough players still counts after one leaves and the process restarts", async () => {
  const before = table([{ name: "Ann" }, { name: "Bob", guest: true }, { name: "Cy" }]);
  before.start();
  await reach(before, "clue");
  before.leave("s3");
  await reach(before, "final");
  const state = structuredClone(before.game.state);

  const { saved, scores } = standings();
  const after = restarted(state, [{ name: "Ann" }, { name: "Bob", guest: true }], scores);
  await reach(after, "lobby");
  assert.deepEqual(saved.find(({ user }) => user === "u1")?.points, state.seats.find((seat) => seat.sid === "s1")?.score);
  assert.deepEqual(after.errors, []);
});

test("a restart mid-round carries the round on with the same word, imposter and clues", async () => {
  const before = table(three);
  before.start();
  await reach(before, "clue");
  const { liar, crew } = roles(before);
  before.submit(crew[0], "tropical");
  const ends = before.game.state.ends;
  const views = Object.fromEntries(["s1", "s2", "s3"].map((sid) => [sid, structuredClone(before.view(sid)!)]));

  const after = restarted(structuredClone(before.game.state), three, standings().scores, views);
  assert.equal(after.game.state.phase, "clue");
  assert.equal(after.game.state.round, 1);
  assert.ok(after.game.state.ends >= ends - 100 && after.game.state.ends > after.now());
  for (const sid of [liar, ...crew]) assert.deepEqual(after.view(sid), views[sid]);

  after.submit(crew[1], "yellow");
  after.submit(liar, "sweet");
  await reach(after, "vote");
  assert.equal(after.game.state.seats.find((seat) => seat.sid === crew[0])?.clue, "TROPICAL");
  for (const sid of crew) after.input(sid, "vote", { sid: liar });
  await reach(after, "guess");
  assert.deepEqual(after.errors, []);
});

test("a restart on the final scores still adds the match to the leaderboard", async () => {
  const before = table(three);
  before.start();
  await reach(before, "final");
  const state = structuredClone(before.game.state);

  const { saved, scores } = standings();
  const after = restarted(state, three, scores);
  await reach(after, "lobby");
  const earned = state.seats.filter((seat) => seat.score > 0).map((seat) => seat.score);
  assert.deepEqual(saved.map(({ points }) => points).sort(), earned.sort());
  assert.deepEqual(after.errors, []);
});

test("ending the match isn't tried again after INVALID", async (ctx) => {
  ctx.mock.method(console, "error", () => {});
  const t = table([{ name: "Ann" }, { name: "Bob" }]);
  let calls = 0;
  t.game.end = () => {
    calls++;
    return Promise.reject(new WordBombError("INVALID", "refused"));
  };
  t.start();
  await reach(t, "clue");
  t.leave("s1");

  await reach(t, "final");
  await wait(t, 60_000);
  assert.equal(calls, 1);
  assert.equal(t.result, null);
});
