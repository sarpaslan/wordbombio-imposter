import { WordBomb } from "@wordbombio/sdk";
import { SecretDeck } from "./src/deck.js";
import { Match, type Game } from "./src/match.js";
import { options } from "./src/options.js";
import { boards } from "./src/standings.js";

const bot = await WordBomb.connect();
const deck = new SecretDeck(bot.words);

bot.mode({ client: new URL("./client", import.meta.url), watch: process.argv.includes("--watch"), options }, (game: Game) => {
  console.log(`[imposter] hosting room ${game.key}`);
  new Match(game, deck, bot.boards);
});

bot.on("error", (e) => console.error("[imposter]", e));
bot.stopWith();
bot.boards.set(boards).catch((e) => console.error("[imposter] could not set up the leaderboard:", e));
console.log(`[imposter] ${bot.me.name} is hosting Imposter`);
