# The Salt Clock of Veyra — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (the user asked for the build,
> playtest and commit to happen in this session). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Ship an offline, painterly 2D point-and-click adventure (`game/`), four real Chrome screenshots,
and a deterministic `main.ts` that writes `/output`.

**Architecture:** One 1280x720 canvas; ES modules under `game/src/`. Rooms are painted once into cached
offscreen canvases by `painter.js`; `main.js` runs a fixed-step update and draws backdrop, state-dependent
dynamics, characters, atmosphere and UI. Story state lives in `state.js`; all puzzle logic is expressed as
hotspot actions in `world.js` + item handlers in `inventory.js`; text lives in `dialogue.js`.

**Tech Stack:** Plain JavaScript ES modules, Canvas 2D, WebAudio, CSS. Node 22+ stdlib for `main.ts` and the
test driver (raw Chrome DevTools Protocol over the built-in `WebSocket`). No dependencies.

**Spec:** `docs/superpowers/specs/2026-12-07-salt-clock-of-veyra-design.md`

## Global Constraints

- Total source under `game/` (html, css, js) stays under ~150 KB so the dossier text fits 163,840 bytes.
- Zero network requests: no external fonts, images, audio or CDNs; system serif font stack only.
- `vendor/makefun-game.ts` byte-for-byte unchanged; `main.ts` is erasable TypeScript, Node stdlib only.
- Screenshots: JPEG, 1280x720, each < 240 KiB, captured from `/usr/bin/google-chrome` by real input.
- Commit on `main`; do not push.

## Review Focus

- A click on a hotspot must always answer (text, item, or a move) even when the story forbids the action.
- Held item + hotspot must show "Use X on Y"; the wrong item must get a specific, non-punishing reply.
- Every room must be enterable and leavable in any state; the belfry door is the only gate.
- Keyboard-only play must reach the ending (Tab reveal, 1-6 items, arrows/Enter for choices, Space/Enter
  advance, Esc release item, M mute, H hotspots).
- Rapid clicking during a cutscene must not corrupt state (the sequencer ignores input while locked).
- Rerunning `main.ts` must give byte-identical output.

## Interfaces (shared names every task uses)

- `state.js`: `createState()`, `remember(state, kind, id)` (kind: `'inspected'|'took'|'solved'`),
  `recalls(state, kind, id)`, `setFlag(state, k)`, `hasFlag(state, k)`, `progress(state)` -> stage index,
  `addItem(state, id)`, `dropItem(state, id)`, `holding(state)`.
- `inventory.js`: `ITEMS` (id -> `{name, desc}`), `useItemOn(game, itemId, hotspotId)` -> boolean,
  `drawItemIcon(ctx, id, x, y, size)`.
- `world.js`: `ROOMS` (id -> `{name, paint, dyn, walk, spawns, hotspots, atmos}`), `hotspotAt(room, x, y)`,
  `verbFor(game, hotspot)` -> tooltip text, `interact(game, hotspot, verb)`.
- `dialogue.js`: `roomIntro(roomId, state)`, `lookText(state, hotspot)`, `orlovTopics(state)`,
  `orlovReply(state, topicId)`, `hintFor(state)`, `ENDING`.
- `character.js`: `createActor(kind)`, `walkTo(actor, x, y, hurry)`, `updateActor(actor, dt, room)`,
  `drawActor(ctx, actor, t, light)`.
- `painter.js`: `paintRoom(id, state)` -> cached canvas, `LAYOUT` anchor constants per room.
- `ui.js`: `drawUI(ctx, game, t)` (plate, choices, inventory, cursor, marks, cards).
- `audio.js`: `createAudio()` -> `{unlock, mute, scene, step, bell, click, chime, murmur, drain, prism, dawn, ui}`.
- `main.js`: builds `game` (state, actor, sequencer, input), exposes `window.veyra` for test introspection.

---

### Task 1: Scaffolding, build script, CDP harness

**Files:** Create `game/index.html`, `game/styles.css`, `main.ts`, `tools/cdp.mjs`, `tools/serve.mjs`, `.gitignore`.

- [ ] Step 1: `main.ts` — recursive copy of `game/` and `screenshots/` to `process.env.MAKEFUN_OUTPUT_DIR ?? '/output'`, then `writeFileSync(join(out,'dossier.json'), buildDossier(out, caps))`.
- [ ] Step 2: `tools/serve.mjs` — static file server for `game/` on a port; `tools/cdp.mjs` — launch Chrome headless with `--remote-debugging-port`, connect by `WebSocket`, helpers `evaluate`, `mouse`, `key`, `shot`, and collectors for console errors, exceptions and requests.
- [ ] Step 3: Verify `node main.ts` writes a dossier for a stub page (expect `dossier.json` present, `schema: makefun/dossier/v1`).
- [ ] Step 4: Commit.

### Task 2: Painter toolkit and the Tide-Gate Quay

**Files:** Create `game/src/painter.js`.

- [ ] Step 1: Toolkit: `makeRng`, `tone`, `wash`, `stroke`, `glow`, `masonry`, `cobbles`, `arch`, `grain`, `nightfall`, `lightPool`.
- [ ] Step 2: `paintQuay` with the layout constants (tower, clock face, door, wheel, brazier, noticeboard, skiff, archway, cistern steps, lantern post).
- [ ] Step 3: Render a debug page in Chrome, capture, and inspect the image; fix composition, values and edges.
- [ ] Step 4: Commit.

### Task 3: Foundry, Cistern, Belfry backdrops

**Files:** Modify `game/src/painter.js`.

- [ ] Step 1: `paintFoundry` (forge glow, beam and chain for the dynamic bell, bench, chest, rack, slate, door).
- [ ] Step 2: `paintCistern(state)` with flooded and drained variants, mural, valve, plinths, vault, satchel.
- [ ] Step 3: `paintBelfry(state)` with storm and dawn panoramas, escapement frame, cradle, crank, shutters.
- [ ] Step 4: Capture and inspect all three; fix. Commit.

### Task 4: Characters

**Files:** Create `game/src/character.js`.

- [ ] Step 1: `createActor`, `walkTo`, convex-polygon clamp, depth scale, `updateActor` (walk phase, pose timers, scarf chain).
- [ ] Step 2: `drawMaren` (asymmetric ochre cloak, lantern-belt glow, scarf ribbon, walk/reach poses) and `drawOrlov` (coat, hat, beard, staff, gestures).
- [ ] Step 3: Capture both in the quay at thumbnail scale; check silhouette readability. Commit.

### Task 5: Story core

**Files:** Create `game/src/state.js`, `game/src/dialogue.js`, `game/src/inventory.js`, `game/src/world.js`, `game/src/main.js`.

- [ ] Step 1: `state.js` flags, ledger and `progress`.
- [ ] Step 2: `dialogue.js` all text: room intros, look/again lines, Orlov's memory-aware topics, hints, ending.
- [ ] Step 3: `inventory.js` items, icon painter, item-on-hotspot handlers with wrong-item replies.
- [ ] Step 4: `world.js` rooms, walk polygons, hotspots, story actions, room transitions.
- [ ] Step 5: `main.js` loop, input, sequencer (say / walk / act / choice), title card.
- [ ] Step 6: Scripted playthrough to the ending in headless Chrome; expect 0 errors. Commit.

### Task 6: UI and audio

**Files:** Create `game/src/ui.js`, `game/src/audio.js`; modify `main.js`.

- [ ] Step 1: Dialogue plate, choice list, inventory strip, verb cursor with tooltip, hotspot glints and reveal, room card, help overlay.
- [ ] Step 2: Procedural soundscape and foley; `M` mutes.
- [ ] Step 3: Keyboard parity check (play to the ending without the mouse). Commit.

### Task 7: Playtest, screenshots, polish pass

**Files:** Create `tools/playtest.mjs`; Create `screenshots/01-quay-cover.jpg` ... `04-belfry-finale.jpg`.

- [ ] Step 1: Driver plays the full game with real mouse/keyboard events, asserts story flags at each step, records console errors, exceptions and requests (expect 0 / 0 / only file or localhost).
- [ ] Step 2: Capture the four screenshots at the scripted moments, each < 240 KiB.
- [ ] Step 3: Inspect all four; do at least one deliberate revision pass (composition, readability, text); re-run and re-capture.
- [ ] Step 4: Commit.

### Task 8: Output verification and final commit

- [ ] Step 1: `MAKEFUN_OUTPUT_DIR=/tmp/opencode/out1 node main.ts` and again into `out2`; `diff -r` (expect identical).
- [ ] Step 2: Confirm the dossier text ends without a cut line and the caps are not exceeded.
- [ ] Step 3: `git status` clean, log tidy, on `main`.
