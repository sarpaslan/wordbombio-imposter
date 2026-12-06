import { fileURLToPath } from "node:url";
import { WordBomb } from "@wordbombio/sdk";
import { SecretDeck } from "./src/deck.js";
import { Match } from "./src/match.js";
import type { Knowledge, TableState } from "./src/shapes.js";

const bot = await WordBomb.connect();
const deck = new SecretDeck(bot.words);

bot.mode<TableState, Knowledge>({ client: fileURLToPath(new URL("./client", import.meta.url)), watch: process.argv.includes("--watch") }, (game) => {
  console.log(`[imposter] hosting room ${game.key}`);
  new Match(game, deck);
});

bot.on("error", (e) => console.error("[imposter]", e));
console.log(`[imposter] ${bot.me.name} is hosting Imposter`);
