# The Salt Clock of Veyra

[![make.fun · best-point-and-click-game-20261206-2000](https://make.fun/badge/best-point-and-click-game-20261206-2000.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![rank](https://make.fun/badge/best-point-and-click-game-20261206-2000/mevlanayalcin/salt-clock-of-veyra/rank.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![reward](https://make.fun/badge/best-point-and-click-game-20261206-2000/mevlanayalcin/salt-clock-of-veyra/reward.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)

A painterly 2D point-and-click adventure in four rooms, for the [make.fun `best-point-and-click-game-20261206-2000`](https://make.fun/bounty/best-point-and-click-game-20261206-2000) bounty. Plain static files: no build step, no
dependencies, no network. Everything on screen is painted with Canvas 2D at start-up and every
sound is synthesised with WebAudio.

The Salt Clock counts the tide and raises the tide-gate. It has stopped at ten past four with the
King Tide an hour out. Maren, the harbor's chronometer-maker, has to restart it. Warden Orlov keeps
the brazier, keeps the count, and remembers everything she does.

## Play

```
node tools/serve.mjs game 8080      # then open http://127.0.0.1:8080/
```

ES modules need http, so open it through the server rather than as a `file://` URL.

| Input | Action |
|---|---|
| Click | walk, inspect, take, talk, go; the cursor says which |
| Right-click | look at anything |
| Double-click | hurry |
| Click an item (or `1`-`6`) | hold it, then click a hotspot to use it |
| `Esc` | put the item back |
| `Tab` / `Shift+Tab` | step through hotspots; `Enter` uses the focused one |
| `H` | show or hide every hotspot |
| `Space` / `Enter` | next line; `1`-`9` or arrows pick a dialogue choice |
| Arrow keys | walk |
| `M` | sound on / off |
| `?` | help |

## Layout

```
game/index.html, styles.css
game/src/main.js        bootstrap, fixed-step loop, input, cutscene sequencer
game/src/state.js       story flags, Orlov's memory ledger, puzzle progression
game/src/world.js       the four rooms: floors, hotspots, story actions, scenery in motion
game/src/dialogue.js    every line of text, Orlov's memory-aware talk, hints, the ending
game/src/inventory.js   the seven items, illustrated icons, item-on-hotspot handlers
game/src/character.js   Maren and Orlov rigs, path walking, gestures, scarf physics
game/src/painter.js     gouache toolkit, lighting, the four room backdrops
game/src/ui.js          dialogue plate, choices, inventory strip, verb cursor, cards
game/src/audio.js       procedural ambience and foley
main.ts                 copies game/ and screenshots/ to the output dir and writes dossier.json
tools/                  headless-Chrome playtest harness, acceptance tests, screenshot script
```

## Tests and screenshots

All of these drive `/usr/bin/google-chrome` through the DevTools protocol with real input events.

```
node tools/test-render.mjs   # every room backdrop is textured, lit and exposed, not flat
node tools/test-actors.mjs   # both figures read against the rooms, at full and thumbnail size
node tools/test-play.mjs     # full playthrough to the ending, by mouse and by keyboard alone
node tools/shots.mjs         # replays the game and captures screenshots/01..04
node tools/test-build.mjs    # main.ts output is valid and byte-identical across runs
```

`tools/view.py` prints a text view (luminance and hue map) of any screenshot, which is how the
screenshots were reviewed.

The four screenshots: `01` the quay with Orlov's line on the plate, `02` the fork on the Tide-Bell,
`03` the cistern mirrors, `04` the Amber Prism seated in the belfry.

## Output

```
MAKEFUN_OUTPUT_DIR=/output node main.ts
```

Copies `game/` and `screenshots/` and writes `dossier.json` with `vendor/makefun-game.ts`.

## Walkthrough (spoilers)

1. Quay: take the **Brass Winch Handle** from the skiff; use it on the **Sluice Wheel**. The gate
   opens but the water stays: the cistern is a bottle with its thumb on it.
2. Bell-Foundry: take **Lamp Oil** from the workbench and the **Brass Tuning Fork** from the rack.
3. Cistern: use the oil on the **corroded Tide Valve**; the cistern drains. Take the **Chest Key**
   from the surveyor's satchel.
4. Bell-Foundry: open the **Sea-Chest**; fit the **Bronze Clapper** to the bell; strike it with the
   fork. The true note releases the tower's tide-lock.
5. Cistern: set the mirrors as the mural says (gull to the dawn, anchor to the noon, moon to the
   dusk); take the **Amber Prism** from the vault.
6. Belfry: fit the **Escapement Anchor**, crank the shutters with the winch handle, seat the prism.
