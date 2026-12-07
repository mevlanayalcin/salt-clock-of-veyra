# The Salt Clock of Veyra — design

Date: 2026-12-07. Status: approved by the user's brief (requirements 1-6); the calls below are mine.

## Intent

A museum-grade, fully offline 2D point-and-click adventure for the make.fun
`best-point-and-click-game-20261206-2000` bounty. The judge ranks mostly from a contact sheet of four
real Chrome screenshots plus a file/function outline, so the design optimises for: painted-looking rooms
that read at thumbnail size, unmistakable character silhouettes, a clue-driven puzzle chain that visits
all four rooms, an NPC who demonstrably remembers, and clean modular source.

## Goals

- Four connected 1280x720 rooms painted procedurally in gouache style (no flat boxes, no external assets).
- A ten-step puzzle chain where every step is justified by something read or seen in the world.
- Warden Orlov's dialogue changes with Maren's exact deeds (inspected / took / solved).
- Mouse + keyboard play, contextual verb cursor, hotspot glints, illustrated inventory, procedural WebAudio.
- Zero network requests, zero console errors, deterministic `node main.ts` output, four screenshots < 240 KiB.

## Non-goals

- No save/load, no mobile touch layout, no combat, no random combine-everything inventory, no libraries.

## Constraints

- Source text of everything under `game/` must fit `text_max_bytes` = 163,840 in the dossier, so the whole
  game is about 140 KB of dense, readable ES modules. Comments are kept short.
- `vendor/makefun-game.ts` stays byte-for-byte unchanged. `main.ts` is Node-stdlib-only erasable TypeScript.
- Screenshots are real renders from `/usr/bin/google-chrome` driven by real mouse/keyboard input.

## Approaches considered

1. **DOM UI over a canvas scene.** Crisp text, but layout can drift with fonts and the painted look splits
   in two. Rejected.
2. **Canvas-only game including all UI** (chosen). One surface, exact 1280x720 composition, the cursor and
   tooltip are drawn where the screenshot needs them.
3. **Pre-rendered image assets** (procedurally generated PNGs). Costs game bytes and loses per-state
   flexibility (water level, shutters, dawn). Rejected; backdrops are painted at boot into offscreen
   canvases and cached.

## The story

The Salt Clock of Veyra counts the tide and raises the tide-gate. It stopped at ten past four with the
King Tide an hour out. Maren, the harbor's chronometer-maker, has to restart it. Warden Orlov keeps the
brazier and the count; he is not a clockmaker, but he remembers everything Maren does.

## Puzzle chain (each step's clue is in the world)

| # | Step | Where | Clue |
|---|------|-------|------|
| 1 | Take the **Brass Winch Handle** from the skiff's winch | Quay | Orlov: the skiff has the only square socket on the quay |
| 2 | Use it on the **bolted Sluice Wheel** -> gate opens, water does not move | Quay | Maren: "a bottle with its thumb on it" |
| 3 | Take **Lamp Oil** from the workbench | Foundry | Chalk notes + ledger notice: "a dry valve is a drowned cellar" |
| 4 | Use it on the **corroded Tide Valve** -> air enters, cistern drains | Cistern | Ledger notice + Orlov |
| 5 | Take the **Brass Tuning Fork** from the resonance rack | Foundry | Rack label "TIDE-BELL — TRUE NOTE" |
| 6 | Take the **Chest Key** from the drowned surveyor's satchel | Cistern (drained) | Orlov: the surveyor kept the chest key in it |
| 7 | Open the **sea-chest** -> **Bronze Clapper** + **Escapement Anchor** | Foundry | Chalk notes |
| 8 | Fit the clapper, then strike the **Tide-Bell** with the fork -> true note releases the tower's tide-lock | Foundry | Chalk notes: "a cracked bell still sings if you find its true note" |
| 9 | Set the **three salt-crystal mirrors** per the mural (Gull-dawn, Anchor-noon, Moon-dusk) -> vault opens -> **Amber Prism** | Cistern | Carved mural; Orlov's grandmother carved it |
| 10 | Belfry: fit the anchor, crank the storm shutters with the winch handle, seat the prism -> dawn ending | Belfry | Orlov + the great lantern |

Items are consumed as they are used (oil, key, clapper, fork), so at most four of the seven are ever held
and the six-slot strip never overflows.

## Orlov's memory

`state.ledger` records `inspected`, `took`, `solved` ids and what was asked. Each of his topics has a base
line plus per-memory variants, and his greeting and "what now?" hint depend on the furthest progress.

## Art pipeline

- `painter.js`: seeded RNG, `wash` (mottled fill + clipped dabs + ragged edge), dry-brush strokes, masonry,
  cobbles, arches, glows, paper grain. Each room is painted day-for-night into an offscreen canvas, then
  multiplied with indigo and lit with amber/teal light pools. State variants: cistern flooded/drained,
  belfry storm/dawn, shutters, clock hands, bell swing.
- Per frame: backdrop blit, state-dependent dynamics (water shimmer, flames, beams, rain, lightning),
  characters, mist, motes, UI.

## UI layout

Dialogue plate hangs top-centre (y 8..~100) so characters and floor stay visible; six-slot illustrated
inventory strip along the bottom (y 612..720); custom verb cursor with tooltip; hotspot glints, `H` reveals all.

## Verification

A Node CDP driver plays the whole game in headless Chrome with real input events, asserts 0 console
errors / 0 exceptions / 0 non-file requests, and captures the four screenshots at the scripted moments.
