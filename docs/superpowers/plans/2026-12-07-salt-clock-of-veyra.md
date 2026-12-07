# The Salt Clock of Veyra — implementation plan

> **For agentic workers:** execute task-by-task with TDD (failing test first). Steps use checkbox syntax.

**Goal:** a complete offline point-and-click adventure under `game/` that wins on painted visuals, story puzzles and clean modules.

**Architecture:** DOM-free story logic (`state`, `world`, `dialogue`, `inventory`) returning Beats, rendered by canvas modules (`painter`, `character`, `ui`) from a fixed-step loop in `main.js`; procedural `audio`.

**Tech Stack:** plain ES modules, Canvas 2D, WebAudio, Node 22 stdlib for `main.ts`, raw CDP over Node's built-in WebSocket for playtesting.

**Spec:** `docs/superpowers/specs/2026-12-07-salt-clock-of-veyra-design.md`

## Global Constraints

- Zero network requests; no external fonts, images, audio or CDNs.
- `vendor/makefun-game.ts` unchanged.
- All game source together under ~155 KiB (dossier `text_max_bytes` is 163840).
- Screenshots: real Chrome renders, JPEG 1280x720, each < 240 KiB.
- Node 22 stdlib only for `main.ts`.

## Review Focus

- A player who tries items in the "wrong" order must get a story-grounded refusal, never a dead end.
- The player can never be soft-locked: every item is re-obtainable only if needed, and consumed items are gone for good.
- Keyboard-only players can reach every hotspot and finish the game.
- Hovering must never throw when the pointer is over UI plates.
- Room transitions and the ending must not leave input stuck in a dialogue state.

---

### Task 1: Story logic (TDD)

**Files:** `tests/story.test.mjs`, `game/src/state.js`, `game/src/world.js`, `game/src/dialogue.js`, `game/src/inventory.js`

- [ ] Write tests: gates, full walkthrough to ending, Orlov memory lines, second-look text, soft-lock check.
- [ ] Run `node --test tests/` and watch them fail.
- [ ] Implement `state.js` (flags, ledger, inventory), `world.js` (rooms, hotspots, inspect/use/travel beats), `dialogue.js` (Orlov topics, memory recap, banter), `inventory.js` (items, icon painters, use dispatch).
- [ ] Run tests until green; commit.

### Task 2: Playable game (TDD)

**Files:** `tools/playtest.mjs`, `tools/cdp.mjs`, `game/index.html`, `game/styles.css`, `game/src/main.js`, `game/src/character.js`, `game/src/painter.js`, `game/src/ui.js`, `game/src/audio.js`

- [ ] Write the CDP playtest (walkthrough by real input, error/network assertions, four screenshot states) and watch it fail.
- [ ] Implement painter toolkit + four rooms, character rigs, UI, audio, main loop.
- [ ] Run playtest until green with 0 console errors; commit.

### Task 3: Visual polish pass

**Files:** `game/src/painter.js`, `game/src/character.js`, `game/src/ui.js`

- [ ] Inspect all four screenshots with `read`; list concrete defects (readability at thumbnail size, palette, composition, cursor tooltip, inventory icons).
- [ ] Fix at least one deliberate visual and one gameplay issue; re-capture; commit.

### Task 4: Packaging and verification

**Files:** `main.ts`, `screenshots/*.jpg`

- [ ] Write `main.ts`; run twice into two directories and `cmp` the dossiers for determinism.
- [ ] Confirm sizes and caps; confirm `vendor/makefun-game.ts` is unchanged (`git diff --stat`).
- [ ] Commit on `main`.
