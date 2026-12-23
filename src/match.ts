import { WordBombError, type HostedGame, type HostedInput, type HostedPlayer, type HostedSubmit } from "@wordbombio/sdk";
import type { SecretDeck } from "./deck.js";
import type { options } from "./options.js";
import { accusedBy, award, clueProblem, foldLatin, ranking, type Seat } from "./rules.js";
import { readSaved } from "./saved.js";
import type { Knowledge, Nope, Outcome, Phase, TableState } from "./shapes.js";
import { POINTS_BOARD, type Scores } from "./standings.js";
import { emptyTable, knowledgeOf, publicState, type Table } from "./table.js";
import { BOARD_MIN, DEAL_TRIES, MS, PLAYERS_MIN, ROUNDS } from "./tuning.js";
import { field, shuffled } from "./util.js";

export type Game = HostedGame<TableState, Knowledge, typeof options>;

const WAITING: ReadonlySet<Phase> = new Set(["clue", "vote", "guess"]);
const OUT_OF_GAME: ReadonlySet<Phase> = new Set(["lobby", "short"]);
const BEFORE_RESULT: ReadonlySet<Phase> = new Set(["shuffle", "deal", "clue", "reveal", "vote", "verdict", "guess"]);

const seatOf = (player: HostedPlayer, score = 0): Seat => ({ sid: player.sid, name: player.name, score, gain: 0, gone: false, clue: null, vote: null, typing: 0 });

const failed = (e: unknown) => console.error("[imposter]", e);

const PASSING: ReadonlySet<string> = new Set(["GAME_SERVER_DOWN", "RATE_LIMITED", "TIMEOUT"]);

const transient = (e: unknown) => e instanceof WordBombError && PASSING.has(e.code);

export class Match {
  private t = emptyTable();
  private secrets: string[] = [];
  private lastTopic: string | null = null;
  private bag: string[] = [];
  private lastImposter: string | null = null;
  private timers: Array<() => void> = [];
  private readonly typedAt = new Map<string, number>();
  private readonly nopedAt = new Map<string, number>();
  private readonly guests = new Map<string, boolean>();
  private saved: Table | null;
  private readonly next: Partial<Record<Phase, () => void>> = {
    short: () => this.end(() => this.game.abort()),
    deal: () => this.enter("clue", this.game.options.clue * 1000),
    clue: () => this.reveal(),
    reveal: () => this.enter("vote", this.game.options.vote * 1000),
    vote: () => this.verdict(),
    verdict: () => (this.t.accused === this.t.imposter ? this.enter("guess", MS.GUESS) : this.settle("escaped")),
    guess: () => this.settle("busted"),
    result: () => this.nextRound(),
    final: () => this.end(() => this.result()),
  };

  constructor(
    private readonly game: Game,
    private readonly deck: SecretDeck,
    private readonly scores: Scores,
  ) {
    this.saved = game.resumed && game.started ? readSaved(game) : null;
    if (!this.saved) this.reset();
    game.on("start", () => this.begin());
    game.on("stop", () => this.reset());
    game.on("join", () => this.publish());
    game.on("leave", ({ player }) => this.drop(player.sid));
    game.on("change", ({ player }) => (player.spectating ? this.drop(player.sid) : this.publish()));
    game.on("submit", (submit) => this.submit(submit));
    game.on("input", (input) => this.input(input));
  }

  private playing(): HostedPlayer[] {
    return [...this.game.players.values()].filter((p) => !p.spectating);
  }

  private present(): Seat[] {
    return this.t.seats.filter((seat) => !seat.gone);
  }

  private active(sid: string): Seat | null {
    return this.t.seats.find((seat) => seat.sid === sid && !seat.gone) ?? null;
  }

  private after(ms: number, fn: () => unknown): void {
    this.timers.push(this.game.after(ms, fn));
  }

  private clearTimers(): void {
    for (const cancel of this.timers.splice(0)) cancel();
  }

  private reset(): void {
    this.clearTimers();
    this.t = emptyTable();
    this.secrets = [];
    this.lastTopic = null;
    this.bag = [];
    this.lastImposter = null;
    this.typedAt.clear();
    this.guests.clear();
    this.game.lateJoin = true;
    this.publish();
  }

  private begin(): void {
    const saved = this.saved;
    this.saved = null;
    if (saved && !OUT_OF_GAME.has(saved.phase)) return this.resume(saved);
    this.reset();
    const players = this.playing();
    if (players.length < PLAYERS_MIN) return this.enter("short", MS.SHORT);
    this.t.seats = players.map((p) => this.seat(p));
    const rounds = this.game.options.rounds;
    this.t.rounds = rounds === "auto" ? Math.min(ROUNDS.MAX, Math.max(ROUNDS.MIN, players.length)) : Number(rounds);
    this.nextRound();
  }

  private resume(saved: Table): void {
    this.reset();
    this.t = saved;
    const { phase, secret, imposter } = saved;
    const playing = this.playing();
    if (phase !== "final" && (!secret || !imposter)) {
      this.t.seats = playing.map((p) => this.seat(p, saved.seats.find((seat) => seat.sid === p.sid)?.score));
      this.t.round = Math.max(0, saved.round - 1);
      return this.nextRound();
    }
    for (const player of playing) if (this.active(player.sid)) this.count(player);
    if (secret) this.secrets = [secret.word];
    this.lastTopic = secret?.topic ?? null;
    this.lastImposter = imposter;
    this.game.lateJoin = phase !== "final" && saved.round < saved.rounds;
    this.run(Math.max(saved.ends - this.game.now(), WAITING.has(phase) ? MS.HURRY : MS.ALL_IN));
    for (const seat of this.present()) if (!playing.some((p) => p.sid === seat.sid)) this.drop(seat.sid);
    this.allIn();
  }

  private enter(phase: Phase, ms: number): void {
    this.t.phase = phase;
    this.t.span = ms;
    this.run(ms);
  }

  private run(ms: number): void {
    const { phase } = this.t;
    const next = this.next[phase];
    this.clearTimers();
    this.t.ends = ms ? this.game.now() + ms : 0;
    if (next) this.after(ms, next);
    if (WAITING.has(phase) && ms > MS.HURRY) this.after(ms - MS.HURRY, () => this.game.emit("hurry", undefined, { to: this.waiting() }));
    this.publish();
  }

  private seat(player: HostedPlayer, score = 0): Seat {
    this.count(player);
    return seatOf(player, score);
  }

  private count(player: HostedPlayer): void {
    this.guests.set(player.userId, player.guest);
    const signedIn = [...this.guests.values()].filter((guest) => !guest).length;
    if (this.guests.size >= BOARD_MIN.PLAYERS && signedIn >= BOARD_MIN.SIGNED_IN) this.t.counts = true;
  }

  private seatLateJoiners(): void {
    for (const player of this.playing()) {
      const seat = this.t.seats.find((s) => s.sid === player.sid);
      if (seat && !seat.gone) continue;
      if (seat) seat.gone = false;
      else this.t.seats.push(this.seat(player));
      if (this.bag.length && !this.bag.includes(player.sid)) this.bag.splice(Math.floor(Math.random() * (this.bag.length + 1)), 0, player.sid);
    }
  }

  private nextRound(): void {
    if (this.t.round < this.t.rounds) this.seatLateJoiners();
    if (this.t.round >= this.t.rounds || this.present().length < PLAYERS_MIN) return this.finish();
    this.t.round++;
    this.game.lateJoin = this.t.round < this.t.rounds;
    for (const seat of this.t.seats) Object.assign(seat, { gain: 0, clue: null, vote: null, typing: 0 });
    Object.assign(this.t, { secret: null, imposter: null, accused: null, guess: null, outcome: null });
    this.enter("shuffle", 0);
    this.deal(0).catch(failed);
  }

  private async deal(tries: number): Promise<void> {
    const signal = this.game.signal;
    const secret = await this.deck.draw(this.game.language, this.secrets, this.lastTopic);
    if (signal.aborted || this.t.phase !== "shuffle") return;
    const imposter = secret ? this.nextImposter() : null;
    if (!secret || !imposter) {
      if (tries + 1 >= DEAL_TRIES) return this.t.round > 1 ? this.finish() : this.end(() => this.game.abort());
      return this.after(MS.RETRY, () => this.deal(tries + 1));
    }
    this.secrets.push(secret.word);
    this.lastTopic = secret.topic;
    this.lastImposter = imposter;
    Object.assign(this.t, { secret, imposter });
    this.enter("deal", MS.DEAL);
  }

  private nextImposter(): string | null {
    const present = this.present().map((seat) => seat.sid);
    this.bag = this.bag.filter((sid) => present.includes(sid));
    if (!this.bag.length) {
      this.bag = shuffled(present);
      const last = this.bag.length - 1;
      if (last > 0 && this.bag[last] === this.lastImposter) [this.bag[0], this.bag[last]] = [this.bag[last], this.bag[0]];
    }
    return this.bag.pop() ?? null;
  }

  private reveal(): void {
    for (const seat of this.t.seats) if (seat.clue) this.game.used.add(foldLatin(seat.clue));
    this.enter("reveal", MS.REVEAL_BASE + MS.REVEAL_EACH * this.t.seats.length);
  }

  private verdict(): void {
    this.t.accused = accusedBy(this.t.seats);
    this.enter("verdict", MS.VERDICT);
  }

  private settle(outcome: Outcome): void {
    if (this.t.imposter) award(this.t.seats, this.t.imposter, outcome);
    this.t.outcome = outcome;
    if (outcome === "busted") this.t.crewWins++;
    this.game.details = [{ label: "Rounds the crew won", value: `${this.t.crewWins} of ${this.t.round}` }];
    this.enter("result", MS.RESULT);
  }

  private finish(): void {
    this.game.lateJoin = false;
    this.enter("final", MS.FINAL);
  }

  private async result(): Promise<void> {
    const ranked = ranking(this.t.seats);
    if (!ranked.length) return this.game.abort();
    const earned = this.earned(ranked);
    await this.game.end({ ranking: ranked.map((seat) => seat.sid), scores: Object.fromEntries(ranked.map((seat) => [seat.sid, seat.score])) });
    for (const { player, points } of earned) void this.scores.submit(POINTS_BOARD, player, points);
  }

  private earned(ranked: readonly Seat[]): Array<{ player: HostedPlayer; points: number }> {
    const playedOut = this.t.round >= this.t.rounds && this.t.outcome !== null;
    if (!playedOut || !this.t.counts) return [];
    return ranked.flatMap((seat) => {
      const player = this.game.players.get(seat.sid);
      return player && seat.score > 0 ? [{ player, points: seat.score }] : [];
    });
  }

  private end(ending: () => Promise<void>): void {
    const signal = this.game.signal;
    ending().catch((e: unknown) => {
      failed(e);
      if (!signal.aborted && transient(e)) this.after(MS.END_RETRY, () => this.end(ending));
    });
  }

  private waiting(): string[] {
    if (this.t.phase === "guess") return this.t.imposter && this.active(this.t.imposter) ? [this.t.imposter] : [];
    const pending = (seat: Seat) => (this.t.phase === "clue" ? seat.clue === null : this.t.phase === "vote" && seat.vote === null);
    return this.present().filter(pending).map((seat) => seat.sid);
  }

  private allIn(): void {
    const now = this.game.now();
    if (!WAITING.has(this.t.phase) || this.waiting().length || this.t.ends - now <= MS.ALL_IN) return;
    this.run(MS.ALL_IN);
  }

  private drop(sid: string): void {
    const seat = this.active(sid);
    if (!seat || OUT_OF_GAME.has(this.t.phase)) return this.publish();
    seat.gone = true;
    if (this.t.phase === "vote") for (const other of this.t.seats) if (other === seat || other.vote === sid) other.vote = null;
    if (BEFORE_RESULT.has(this.t.phase)) {
      if (sid === this.t.imposter) return this.settle("left");
      if (this.present().length < PLAYERS_MIN) return this.finish();
    }
    this.publish();
    this.allIn();
  }

  private submit({ player, word, valid, folded }: HostedSubmit<TableState, Knowledge, typeof options>): void {
    const seat = this.active(player.sid);
    const secret = this.t.secret;
    if (!seat || !secret) return;
    const real = valid || folded;
    if (this.t.phase === "clue" && seat.clue === null) {
      const problem = clueProblem(word, real, secret.word, seat.sid !== this.t.imposter, this.game.used);
      if (problem) return this.nope(seat.sid, problem);
      seat.clue = word;
      this.publish();
      return this.allIn();
    }
    if (this.t.phase === "guess" && seat.sid === this.t.imposter) {
      const right = word === secret.word;
      if (!right && !real) return this.nope(seat.sid, "word");
      this.t.guess = word;
      this.settle(right ? "stole" : "busted");
    }
  }

  private input({ player, name, data }: HostedInput<TableState, Knowledge, typeof options>): void {
    const seat = this.active(player.sid);
    if (!seat) return;
    if (name === "vote") this.vote(seat, field(data, "sid"));
    else if (name === "typing") this.typing(seat);
  }

  private vote(seat: Seat, target: unknown): void {
    if (this.t.phase !== "vote" || typeof target !== "string") return;
    const pick = this.active(target);
    if (!pick) return;
    if (pick === seat) return this.nope(seat.sid, "self");
    seat.vote = pick.sid;
    this.publish();
    this.allIn();
  }

  private typing(seat: Seat): void {
    const writing = (this.t.phase === "clue" && seat.clue === null) || (this.t.phase === "guess" && seat.sid === this.t.imposter);
    const now = Date.now();
    if (!writing || now - (this.typedAt.get(seat.sid) ?? 0) < MS.TYPING) return;
    this.typedAt.set(seat.sid, now);
    seat.typing = Math.round(this.game.now() + MS.TYPING_SHOW);
    this.publish();
  }

  private nope(sid: string, why: Nope): void {
    const now = this.game.now();
    if (now - (this.nopedAt.get(sid) ?? 0) < MS.NOPE) return;
    this.nopedAt.set(sid, now);
    this.game.emit("nope", { why }, { to: sid });
  }

  private publish(): void {
    if (this.t.phase === "lobby") this.t.seats = this.playing().map((p) => seatOf(p));
    this.game.state = publicState(this.t, PLAYERS_MIN);
    for (const sid of this.game.players.keys()) this.game.view(sid, knowledgeOf(this.t, sid));
  }
}
