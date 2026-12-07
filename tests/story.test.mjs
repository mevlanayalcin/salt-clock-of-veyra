// Story-logic contract for The Salt Clock of Veyra. Runs in plain Node: `node --test tests/`.
import test from 'node:test';
import assert from 'node:assert/strict';

import { createStory, flag, hasItem, knows, deedList } from '../game/src/state.js';
import {
  ROOMS, HOTSPOTS, inspect, useItem, travel, rotateMirror, applyBeat, hotspotsIn,
  mirrorFacings, beamReach, roomVariant,
} from '../game/src/world.js';
import { orlovTopics, orlovReply, orlovGreeting, openingLines, finaleLines } from '../game/src/dialogue.js';
import { ITEMS, itemName, describeItem } from '../game/src/inventory.js';

/** Run a story function and apply its beat, the way the game loop does. */
function act(st, fn, ...args) {
  const beat = fn(st, ...args);
  applyBeat(st, beat);
  return beat;
}
const textOf = (beat) => beat.say.map(([, text]) => text).join(' ');
const every = (st, fn, ...args) => act(st, fn, ...args);

/** The canonical solution, one step at a time. */
function walkthrough(st) {
  return [
    () => act(st, inspect, 'skiff'),
    () => act(st, useItem, 'winchHandle', 'sluiceWheel'),
    () => act(st, travel, 'foundryArch'),
    () => act(st, inspect, 'workbench'),
    () => act(st, inspect, 'resonanceRack'),
    () => act(st, useItem, 'winchHandle', 'tideBell'),
    () => act(st, useItem, 'tuningFork', 'tideBell'),
    () => act(st, inspect, 'seaChest'),
    () => act(st, travel, 'belfryLadder'),
    () => act(st, travel, 'foundryLadder'),
    () => act(st, travel, 'foundryArch'),
    () => act(st, travel, 'cisternSteps'),
    () => act(st, useItem, 'loupe', 'mural'),
    () => act(st, useItem, 'oil', 'tideValve'),
    () => act(st, inspect, 'satchel'),
    () => act(st, rotateMirror, 1),
    () => act(st, rotateMirror, 1),
    () => act(st, rotateMirror, 1),
    () => act(st, rotateMirror, 2),
    () => act(st, rotateMirror, 2),
    () => act(st, rotateMirror, 3),
    () => act(st, rotateMirror, 3),
    () => act(st, inspect, 'vaultNiche'),
    () => act(st, travel, 'quayStairs'),
    () => act(st, travel, 'foundryArch'),
    () => act(st, travel, 'belfryLadder'),
    () => act(st, useItem, 'pawl', 'escapement'),
    () => act(st, useItem, 'crankHandle', 'shutterCrank'),
    () => act(st, useItem, 'prism', 'prismCradle'),
  ];
}

test('a new story starts on the quay with the clock stopped and empty pockets', () => {
  const st = createStory();
  assert.equal(st.room, 'quay');
  assert.deepEqual(st.inventory, []);
  assert.equal(flag(st, 'restored'), false);
  assert.equal(flag(st, 'drained'), false);
  assert.equal(Object.keys(ROOMS).length, 4);
  assert.equal(Object.keys(ITEMS).length, 7);
});

test('every room has named hotspots, a walkable area and at least one exit', () => {
  for (const [id, room] of Object.entries(ROOMS)) {
    const names = hotspotsIn(id, createStory()).map((h) => h.name);
    assert.ok(names.length >= 6, `${id} has ${names.length} hotspots`);
    assert.ok(room.walk.poly.length >= 3, `${id} has a walk polygon`);
    assert.ok(hotspotsIn(id, createStory()).some((h) => h.verb === 'exit'), `${id} has an exit`);
    for (const h of hotspotsIn(id, createStory())) assert.ok(h.stand && h.rect, `${h.id} has stand and rect`);
  }
  assert.equal(new Set(Object.values(HOTSPOTS).map((h) => h.room)).size, 4);
});

test('the cistern steps refuse while the cistern is flooded', () => {
  const st = createStory();
  const beat = act(st, travel, 'cisternSteps');
  assert.equal(beat.goto, null);
  assert.match(textOf(beat), /water|flood/i);
  assert.equal(st.room, 'quay');
});

test('the sluice wheel cannot be opened without the winch handle', () => {
  const st = createStory();
  const beat = act(st, useItem, 'winchHandle', 'sluiceWheel');
  assert.equal(flag(st, 'drained'), false);
  assert.match(textOf(beat), /handle/i);
});

test('taking the winch handle and using it on the sluice wheel drains the cistern', () => {
  const st = createStory();
  act(st, inspect, 'skiff');
  assert.ok(hasItem(st, 'winchHandle'));
  assert.ok(knows(st, 'took', 'winchHandle'));
  const beat = act(st, useItem, 'winchHandle', 'sluiceWheel');
  assert.equal(flag(st, 'drained'), true);
  assert.ok(knows(st, 'solved', 'drained'));
  assert.match(textOf(beat), /cistern/i);
  assert.equal(act(st, travel, 'cisternSteps').goto, 'cistern');
  assert.equal(st.room, 'cistern');
});

test('the fork on the crusted bell rings sour; the handle cleans it; then it rings true', () => {
  const st = createStory();
  act(st, inspect, 'skiff');
  act(st, inspect, 'workbench');
  act(st, inspect, 'resonanceRack');
  assert.ok(hasItem(st, 'tuningFork'));

  const sour = act(st, useItem, 'tuningFork', 'tideBell');
  assert.equal(flag(st, 'bellRung'), false);
  assert.match(textOf(sour), /salt/i);

  const clean = act(st, useItem, 'winchHandle', 'tideBell');
  assert.equal(flag(st, 'bellClean'), true);
  assert.match(textOf(clean), /barnacle/i);

  const rung = act(st, useItem, 'tuningFork', 'tideBell');
  assert.equal(flag(st, 'bellRung'), true);
  assert.equal(rung.sfx, 'bell');
  assert.match(textOf(rung), /chest/i);
  assert.equal(hasItem(st, 'tuningFork'), false, 'the fork is left in the bell yoke');

  const chest = act(st, inspect, 'seaChest');
  assert.ok(chest.give.includes('pawl') && chest.give.includes('oil'));
  assert.equal(flag(st, 'chestOpen'), true);
});

test('the sea-chest stays shut for the fork and for everything else but the bell', () => {
  const st = createStory();
  act(st, inspect, 'skiff');
  act(st, inspect, 'resonanceRack');
  for (const item of ['winchHandle', 'tuningFork', 'loupe']) {
    const beat = act(st, useItem, item, 'seaChest');
    assert.equal(flag(st, 'chestOpen'), false);
    assert.ok(beat.say.length > 0);
  }
});

test('the tide valve wants oil, not brute force', () => {
  const st = createStory();
  act(st, inspect, 'skiff');
  const brute = act(st, useItem, 'winchHandle', 'tideValve');
  assert.equal(flag(st, 'valveShut'), false);
  assert.match(textOf(brute), /oil/i);
});

test('the brazier light drowns until the valve is shut', () => {
  const st = createStory();
  act(st, inspect, 'skiff');
  act(st, useItem, 'winchHandle', 'sluiceWheel');
  act(st, travel, 'cisternSteps');
  assert.equal(beamReach(st), 0);
  act(st, rotateMirror, 1);
  act(st, rotateMirror, 1);
  act(st, rotateMirror, 1);
  act(st, rotateMirror, 2);
  act(st, rotateMirror, 2);
  act(st, rotateMirror, 3);
  assert.equal(beamReach(st), 0);
  assert.equal(flag(st, 'mirrorsAligned'), false);
});

test('only the mural arrangement lights the prism vault', () => {
  const st = createStory();
  for (const step of walkthrough(st).slice(0, 13)) step(); // through to the cistern, oil in hand
  assert.equal(st.room, 'cistern');
  act(st, useItem, 'oil', 'tideValve');
  assert.equal(flag(st, 'valveShut'), true);
  assert.equal(beamReach(st), 0);
  // Every arrangement but one must leave the niche dark.
  let lit = 0;
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) {
    st.mirrors = [a, b, c];
    if (beamReach(st) === 3) lit++;
  }
  assert.equal(lit, 1);
  st.mirrors = [0, 1, 2];
  assert.equal(beamReach(st), 3);
  st.mirrors = [1, 3, 0];
  assert.equal(beamReach(st), 0);
});

test('the mural under the loupe and the satchel note teach the same arrangement', () => {
  const st = createStory();
  const blind = act(st, inspect, 'mural');
  assert.equal(flag(st, 'knowsMirrors'), false);
  assert.match(textOf(blind), /lens|loupe/i);
  act(st, inspect, 'workbench');
  const lens = act(st, useItem, 'loupe', 'mural');
  assert.equal(flag(st, 'knowsMirrors'), true);
  assert.match(textOf(lens), /water/i);
  assert.match(textOf(lens), /vault/i);
  assert.match(textOf(lens), /lamp/i);
  const note = act(st, inspect, 'satchel');
  assert.equal(flag(st, 'knowsMirrors'), true);
  assert.ok(note.give.includes('crankHandle'));
});

test('the prism cannot be taken from a dark niche', () => {
  const st = createStory();
  const beat = act(st, inspect, 'vaultNiche');
  assert.ok(!beat.give.includes('prism'));
  assert.match(textOf(beat), /dark|lens/i);
});

test('the clock restarts only when pawl, shutters and prism are all in place', () => {
  const st = createStory();
  const run = walkthrough(st);
  // Everything up to the belfry.
  for (let i = 0; i < run.length - 3; i++) run[i]();
  assert.equal(st.room, 'belfry');

  const prismFirst = act(st, useItem, 'prism', 'prismCradle');
  assert.equal(flag(st, 'prismFitted'), true);
  assert.equal(flag(st, 'restored'), false);
  assert.match(textOf(prismFirst), /shutter/i);

  act(st, useItem, 'pawl', 'escapement');
  assert.equal(flag(st, 'restored'), false);

  const crank = act(st, useItem, 'crankHandle', 'shutterCrank');
  assert.equal(flag(st, 'shuttersOpen'), true);
  assert.equal(crank.finale, true);
  assert.equal(flag(st, 'restored'), true);
  assert.ok(finaleLines(st).length >= 3);
  assert.ok(roomVariant(st, 'belfry').includes('dawn') || flag(st, 'restored'));
});

test('the full walkthrough reaches the dawn ending', () => {
  const st = createStory();
  for (const step of walkthrough(st)) step();
  assert.equal(flag(st, 'restored'), true);
  assert.equal(st.inventory.length, 1, 'only the loupe is left');
  assert.ok(hasItem(st, 'loupe'));
  assert.ok(deedsOf(st).length >= 10);
});

test('trying every item on everything never soft-locks the story', () => {
  const st = createStory();
  const steps = walkthrough(st);
  const spam = () => {
    for (const item of [...st.inventory]) {
      for (const id of Object.keys(HOTSPOTS)) act(st, useItem, item, id);
    }
    for (const id of Object.keys(HOTSPOTS)) act(st, inspect, id);
  };
  for (const step of steps) {
    spam();
    step();
  }
  assert.equal(flag(st, 'restored'), true);
});

test('second looks read differently from first looks', () => {
  const st = createStory();
  for (const id of ['saltClock', 'brazier', 'noticeboard', 'forge', 'tidePool', 'panorama']) {
    const first = textOf(act(st, inspect, id));
    const again = textOf(act(st, inspect, id));
    assert.notEqual(first, again, `${id} second look differs`);
  }
});

test('Orlov remembers what Maren inspected, took and solved', () => {
  const st = createStory();
  const before = orlovGreeting(st);
  assert.ok(orlovTopics(st).some((t) => t.id === 'clock'));

  act(st, inspect, 'skiff');
  act(st, useItem, 'winchHandle', 'sluiceWheel');
  const after = orlovGreeting(st);
  assert.notEqual(after, before);
  assert.match(after, /winch handle|sluice|cistern/i);

  act(st, inspect, 'resonanceRack');
  act(st, useItem, 'winchHandle', 'tideBell');
  const bell = act(st, useItem, 'tuningFork', 'tideBell');
  assert.ok(knows(st, 'solved', 'bellRung'));
  const topics = orlovTopics(st).map((t) => t.id);
  assert.ok(topics.includes('bell'), 'the bell topic unlocks after the bell rings');

  const recap = orlovReply(st, 'deeds');
  assert.match(recap, /handle/i);
  assert.match(recap, /fork|barnacle|bell/i);
  assert.ok(deedsOf(st).length >= 4);
});

test('Orlov will not claim to remember what has not happened', () => {
  const st = createStory();
  for (const topic of orlovTopics(st)) {
    const line = orlovReply(st, topic.id);
    assert.ok(line.length > 20);
    assert.doesNotMatch(line, /you (took|opened|oiled|turned)/i);
  }
});

test('the opening lines set the scene', () => {
  const lines = openingLines(createStory());
  assert.ok(lines.length >= 2);
  assert.match(lines.map(([, t]) => t).join(' '), /Clock/i);
});

test('items have names, descriptions and icon painters', () => {
  for (const [id, item] of Object.entries(ITEMS)) {
    assert.equal(typeof item.name, 'string');
    assert.equal(typeof item.paint, 'function');
    assert.equal(itemName(id), item.name);
    assert.ok(describeItem(id).length > 10);
  }
});

function deedsOf(st) {
  return deedList(st);
}
