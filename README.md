# Imposter

A hidden role game for Word Bomb. Everyone gets the same secret word on a private card, except one player, the imposter, who only gets the category. Everyone types one clue, the clues flip over together, and the table votes on who's faking it.

## Run it

You need Node 22.12 or newer.

1. Make an application at https://wordbomb.io/bots and turn on **Game mode** in its settings. Imposter plays best with 3 or more, so set **Minimum to start** to 3 there too (2 works for trying it out with a friend).
2. Copy `.env.example` to `.env` and paste the application's key in:

   ```
   WORDBOMB_KEY=wbb_...
   ```

3. Install and start it:

   ```sh
   npm install
   npm start
   ```

4. In Word Bomb, open a room, pick **App** mode and your application in the room settings, and start the game.

## Live reload

```sh
npm run dev
```

Same as `npm start`, but it uploads `client/` again every time you save a file in it, and open rooms reload the game right away. Changes to `server.ts` or `src/` still need a restart.

## How it plays

1. **Shuffle and deal.** A category and a word are picked from the Words API in the room's language. Each player's card flips up: the crew see the word, the imposter sees "IMPOSTER" and the category. Tap your card to hide it again.
2. **Clues.** Everyone types one real word. The crew can't use the secret word or a word that contains it, and nobody can reuse a clue from an earlier round. Clues stay face down until everyone's in (or time runs out), then flip over together.
3. **Vote.** Type a player's number or tap their card. You can switch until everyone has voted. Most votes gets accused, and a tie accuses nobody.
4. **Verdict.** Vote chips fly onto the players they picked, and the imposter gets masked and stamped. If the imposter was caught, they get one guess at the word to steal the round.
5. **Scores.** Voting for the imposter is +1. If the crew wins (imposter caught and the guess misses), everyone in the crew gets +1. If the imposter escapes or steals, they get +2.

A game is one round per player, 3 to 6 rounds, so most players get a turn as the imposter. If the imposter leaves mid-round the round ends with no points, and if only one player is left the game ends.

## How the code is laid out

The server owns the whole game. The client only draws it and sends what players type and tap.

| | |
|---|---|
| `server.ts` | Connects with the key from `.env` and runs a `Match` for every room that picks the app |
| `src/match.ts` | The game flow: phases, timers, inputs, joins and leaves |
| `src/table.ts` | The game's data, and what each player is allowed to see of it |
| `src/rules.ts` | Clue rules, vote tally, scoring and ranking |
| `src/deck.ts` | Picks a category and a secret word from the Words API |
| `src/shapes.ts` | The state and view shapes the client reads |
| `src/saved.ts` | Reads scores back from the last state after a restart |
| `src/tuning.ts` | Phase lengths and points |
| `src/util.ts` | Small helpers |
| `client/index.html` | A canvas, one hidden text input and a screen reader status line, with `js/main.js` as an ES module |
| `client/js/main.js` | Wires `wb` to the rest and redraws the canvas 30 times a second |
| `client/js/stage.js`, `layout.js` | Picks the pixel scale and where everything goes at a given size |
| `client/js/seats.js`, `card.js`, `prompt.js` | The table, your private card and the typing bar |
| `client/js/screens.js`, `bar.js` | Lobby, final scores and connection screens, and the round, category and fuse bar |
| `client/js/palette.js`, `glyphs.js`, `text.js` | The 15 colors and the two bitmap fonts |
| `client/js/sprites.js`, `draw.js`, `cloth.js`, `avatars.js` | Sprites, boxes, the tablecloth and pixel portraits |
| `client/js/sound.js`, `fx.js` | WebAudio sounds and pixel particles |
| `client/js/read.js`, `copy.js` | Checks state and views before anything draws them, and all the text |

A few things worth knowing:

- `server.ts` types the game with `bot.mode<TableState, Knowledge>()`, so `game.state` and `game.view()` are checked against `src/shapes.ts`.
- Hidden facts (clues, votes, the imposter, the word) only go into the public state once the phase reveals them. Until then each player's private view carries what they're allowed to know.
- Deadlines are on the shared clock: the state carries `ends` from `game.now()`, and the client counts down to it with `wb.now()`, so nothing streams per second. When everyone has clued or voted, the deadline drops to about a second.
- Typing bubbles ride in the state as a time on the shared clock, at most one update per player a second, so a big room doesn't flood the event budget.
- Phase timers run on `game.after`, so they stop on their own when the match ends. If ending the match fails (say the connection blips), it tries again a few seconds later.
- Spectators, late joiners and players who left the round watch without spoilers, so nobody can leak the answer in chat. They see what the table sees, every clue, vote and the imposter at the verdict, and the word once the round is over.
- If the process restarts mid-game, scores and the round come back from the last state and the round is dealt again.

### The look

Everything is pixel art drawn in code, with no image, font or sound files. The table is laid out a few hundred pixels wide and scaled up by a whole number so every pixel stays square, from a phone in portrait to a wide monitor. Shading is dithered from one 15-color palette, the fonts and sprites are rows of characters you can read in the source, and avatars are shrunk and repainted in the palette. The typing bar is a real `<input>` kept invisible over its drawing, so phone keyboards work. Sound follows Word Bomb's volume setting.

### What goes over the wire

State, seen by everyone: `phase`, `round`, `rounds`, `ends` and `span` (the deadline on the shared clock and the phase length, 0 when untimed), `topic`, `seats` (`{ sid, name, score, gain, done, clue, gone, typing }`), `min` (the fewest players a game needs), and from the verdict on `votes`, `accused` and `imposter`, then `word`, `guess` and `outcome`.

Each player's view: `{ role, word, imposter, clues, votes }`, with `role` being `crew`, `imposter`, `audience`, or null before the deal.

Events: `nope { why }` tells only the sender why a clue, guess or vote was refused, and `hurry` goes to players who still owe a clue, vote or guess 10 seconds before time's up.

Inputs: `wb.submit(word)` for clues and the guess, `vote { sid }` and `typing`.

## Troubleshooting

- **The app shows as offline in the room.** The process isn't running or couldn't log in, so check the terminal. If it says `MODE_OFF`, turn on Game mode in the application's settings and leave the process running: it starts hosting on its own. `FORBIDDEN` means the game server refused it: Game mode is off, the application is deleted or banned, or its owner's account can't run applications.
- **Key errors.** `INVALID` means `WORDBOMB_KEY` is missing or doesn't look like a key, and `AUTH_FAILED` means the key is wrong or was reset. Copy it again from https://wordbomb.io/bots into `.env` in this folder.
- **Nothing happens when the game starts.** Make sure the room has App mode and your application picked, and that the terminal printed `hosting room ...`. If the room says the app needs more players, that's the minimum you set in the application's settings. If it jumps straight to the final scores, the Words API didn't send a word, so check the terminal and try again in a minute.
