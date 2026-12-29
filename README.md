# Imposter

A hidden role game for Word Bomb. Everyone gets the same secret word on a private card, except one player, the imposter, who only gets the category. Everyone types one clue, the clues flip over together, and the table votes on who's faking it.

<img src="docs/clues.webp" width="480" alt="Imposter's clue round">

*The clue round: your card shows the secret word and its category, and three players have locked in a clue.*

<img src="docs/vote.webp" width="480" alt="Imposter's vote">

*The vote: all the clues are face up, and the table picks who doesn't fit.*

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

4. In Word Bomb, open a room, pick **App** mode and your application in the room settings, set the options below if you like, and start the game.

## Options

Hosts pick these in room settings before a match. `src/options.ts` declares them, the server reads them from `game.options`, and the lobby shows them from `wb.options`.

| Option | Values | Default |
|---|---|---|
| Rounds | One per player (at least 3, at most 6), or 3, 5 or 8 | One per player |
| Clue time (seconds) | 15 to 120, in steps of 5 | 45 |
| Vote time (seconds) | 15 to 90, in steps of 5 | 35 |

## Test it

```sh
npm test
npm run typecheck
```

`test/imposter.test.ts` plays whole matches with `@wordbombio/sdk/testing`: a clock the test moves by hand, test players, and `createTestWords` standing in for the Words API, so nothing connects to Word Bomb. Dealing waits on the Words API, so the tests `await t.settle()` between clock steps to let each deal land. It covers a full match down to the results, the imposter's card having no word, the options, the clue rules, a match too small to play, a Words API with no words, players leaving, and the points saved once the match has ended.

## Live reload

```sh
npm run dev
```

Same as `npm start`, but it uploads `client/` again every time you save a file in it, and open rooms reload the game right away. Changes to `server.ts` or `src/` still need a restart.

## How it plays

1. **Shuffle and deal.** A category and a word are picked from the Words API in the room's language. Each player's card flips up: the crew see the word, the imposter sees "IMPOSTER" and the category. Category names are Word Bomb's own (`wb.categoryName`), in each player's language, or the category's id when Word Bomb has no name for it. Tap your card to hide it again.
2. **Clues.** Everyone types one real word. The crew can't use the secret word or a word that contains it, and nobody can reuse a clue from an earlier round. Clues stay face down until everyone's in (or time runs out), then flip over together. Players whose language is written right to left (`wb.direction()`) type right to left.
3. **Vote.** Type a player's number or tap their card. You can switch until everyone has voted. Most votes gets accused, and a tie accuses nobody.
4. **Verdict.** Vote chips fly onto the players they picked, and the imposter gets masked and stamped. If the imposter was caught, they get one guess at the word to steal the round.
5. **Scores.** Voting for the imposter is +1. If the crew wins (imposter caught and the guess misses), everyone in the crew gets +1. If the imposter escapes or steals, they get +2.

A game is one round per player, 3 to 6 rounds, unless the host picks 3, 5 or 8, and nobody is the imposter twice before everyone has had a turn. If the imposter leaves mid-round the round ends with no points, and if only one player is left the game ends. Word Bomb's results screen then shows everyone's points. A match started with one player, or one where the Words API never sends the first word, ends with no results.

The application's profile has a **Total points** leaderboard: every match played to its last round adds the points from its results screen to each signed-in player's total. The match needs at least 3 different players, at least 2 of them signed in. Anyone who was dealt in counts toward that, so it still counts when some of them leave.

## How the code is laid out

The server owns the whole game. The client only draws it and sends what players type and tap.

| | |
|---|---|
| `server.ts` | Connects with the key from `.env` and runs a `Match`, with the options, for every room that picks the app |
| `src/match.ts` | The game flow: phases, timers, inputs, joins, leaves and the match result |
| `src/options.ts` | The options hosts pick |
| `src/table.ts` | The game's data, and what each player is allowed to see of it |
| `src/rules.ts` | Clue rules, vote tally, scoring and ranking |
| `src/deck.ts` | Picks a category and a secret word from the Words API |
| `src/shapes.ts` | The state and view shapes the client reads |
| `src/standings.ts` | The leaderboard on the application's profile |
| `src/saved.ts` | Rebuilds the table from the last state and views after a restart |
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
| `client/js/read.js`, `copy.js` | Checks state, views and options before anything draws them, and all the text |
| `test/imposter.test.ts` | Plays matches with the SDK's testing kit |

A few things worth knowing:

- `src/match.ts` types the game as `HostedGame<TableState, Knowledge, typeof options>`, so `game.state`, `game.view()` and `game.options` are checked against `src/shapes.ts` and `src/options.ts`.
- Hidden facts (clues, votes, the imposter, the word) only go into the public state once the phase reveals them. Until then each player's private view carries what they're allowed to know.
- Deadlines are on the shared clock: the state carries `ends` from `game.now()`, and the client counts down to it with `wb.now()`, so nothing streams per second. When everyone has clued or voted, the deadline drops to about a second.
- Typing bubbles ride in the state as a time on the shared clock, at most one update per player a second, so a big room doesn't flood the event budget.
- Phase timers run on `game.after`, so they stop on their own when the match ends.
- The match ends with `game.end({ ranking, scores })`, or `game.abort()` when there's nobody to rank or no round was played. The package tries again by itself while the game server is down, busy or slow to answer, and the points are saved once the match has ended, even when that answer got lost.
- The leaderboard is defined with `bot.boards.set` on every start, and each player's points are saved once per match, after `game.end` went through. Matches that were stopped or cut short add nothing, and neither do matches that never had 3 different players with 2 of them signed in. Guests and players who left before the end get no points on it. `counts` in the state remembers that a match had enough players, so it holds when players leave and when the process restarts.
- Revealed clues go in `game.used`, which the SDK empties when a match starts, so a clue can't come back in a later round.
- In the lobby and on the final scores, click a player to open their Word Bomb profile (`wb.profile`). During a round a click on a player is only ever a vote.
- Players who join mid-game take a seat at 0 points when the next round is dealt, and someone who stops spectating gets their seat and points back. Until then they watch. In the last round there is no next deal, so `game.lateJoin` is off and the room shows no Join button until the match is over.
- Spectators, late joiners and players who left the round watch without spoilers, so nobody can leak the answer in chat. They see what the table sees, every clue, vote and the imposter at the verdict, and the word once the round is over.
- If the process restarts mid-game, the round carries on where it was: `src/saved.ts` puts the table back together from the last state and the players' own views, and players get at least 10 seconds to finish a clue, vote or guess. A round that was still being dealt, or whose imposter is gone, is dealt again. Clues from earlier rounds can be played again after a restart, since `game.used` only lives in memory.
- `game.details` puts how many rounds the crew won on the match's history page.

### The look

Everything is pixel art drawn in code, with no image, font or sound files. The table is laid out a few hundred pixels wide and scaled up by a whole number so every pixel stays square, from a phone in portrait to a wide monitor. Shading is dithered from one 15-color palette, the fonts and sprites are rows of characters you can read in the source, and avatars are shrunk and repainted in the palette. The typing bar is a real `<input>` kept invisible over its drawing, so phone keyboards work, and while one covers part of the page (`wb.insets`), the table is drawn in the part that's left. When that part is low, as on a phone held sideways, your card and the typing bar go beside the players if that makes the letters bigger. Sound follows Word Bomb's volume setting.

### What goes over the wire

State, seen by everyone: `phase`, `round`, `rounds`, `ends` and `span` (the deadline on the shared clock and the phase length, 0 when untimed), `topic`, `seats` (`{ sid, name, score, gain, done, clue, gone, typing }`), `min` (the fewest players a game needs), and from the verdict on `votes`, `accused` and `imposter`, then `word`, `guess` and `outcome`. `counts` is whether enough players took part for the leaderboard, and `crewWins` how many rounds the crew won.

Each player's view: `{ role, word, imposter, clues, votes }`, with `role` being `crew`, `imposter`, `audience`, or null before the deal.

Events: `nope { why }` tells only the sender why a clue, guess or vote was refused, and `hurry` goes to players who still owe a clue, vote or guess 10 seconds before time's up.

Inputs: `wb.submit(word)` for clues and the guess, `vote { sid }` and `typing`.

Options, read in the client as `wb.options`: `{ rounds, clue, vote }`.

## Troubleshooting

- **The app shows as offline in the room.** The process isn't running or couldn't log in, so check the terminal. If it says `MODE_OFF`, turn on Game mode in the application's settings and leave the process running: it starts hosting on its own. `FORBIDDEN` means the game server refused it: Game mode is off, the application is deleted or banned, or its owner's account can't run applications. It tries again every 5 minutes, and at once when the application's settings change.
- **Key errors.** `INVALID` means `WORDBOMB_KEY` is missing or doesn't look like a key, and `AUTH_FAILED` means the key is wrong or was reset. Copy it again from https://wordbomb.io/bots into `.env` in this folder.
- **Nothing happens when the game starts.** Make sure the room has App mode and your application picked, and that the terminal printed `hosting room ...`. If the room says the app needs more players, that's the minimum you set in the application's settings. If it ends right after shuffling, or jumps to the final scores later on, the Words API didn't send a word, so check the terminal and try again in a minute. `QUOTA_SPENT` there means the application used up its Words API calls for the day, and they come back at 00:00 UTC.
