// dialogue.js — every word the game says: scene descriptions, Warden Orlov's memory-aware talk,
// progressive hints and the ending. Look texts are lists of observations: each look shows the next.
import { hasFlag as f, recalls, progress } from './state.js';

export const SPEAKER = { maren: 'MAREN', orlov: 'WARDEN ORLOV', note: '' };

// ---- arriving somewhere
export const INTRO = {
  quay: ["Veyra Harbor, the hour before the King Tide. The Salt Clock has stopped, and the sea is keeping its own time.", "Maren, the harbor's chronometer-maker, comes up the quay with her tools at her belt and the tide in her ears."],
  foundry: ["The Bell-Foundry smells of beeswax, coal smoke and old arguments. Master Anselm's bench is exactly as he left it, down to the mug.", 'He always said a stopped clock was a clock with something to say.'],
  cistern: ['Steps lead down under the quay. The air tastes of salt and old stone.', 'The cistern is flooded to the last step. Something under the water is glowing, patient as a held breath.'],
  belfry: ['The Lantern Belfry. Below, Veyra lies braced for a flood; above, the storm leans on the glass.', "There's the heart of it. And there's what's missing."],
};
export const REVISIT = {
  quay: 'The quay again. The brazier is the only thing here that still keeps a schedule.',
  foundry: 'The foundry ticks to itself. Almost.',
  cistern: 'The cistern. The water keeps its own counsel down here.',
  belfry: 'The belfry. The wind goes round the tower like a cat.',
};
export const DRAINED = 'The water is gone. The tide-pool glows turquoise in the dark, and three salt crystals stand around it like tall pale listeners.';

// ---- looking at things
export const LOOKS = {
  // Tide-Gate Quay
  clock: (s) => (f(s, 'dawn') ? ['The hands are moving again. Ten past four, and eleven past, and twelve. I could watch that all day.']
    : ["The Salt Clock. Bronze hands stopped at ten past four, the amber dial still glowing from some light I can't see.", "The hands haven't moved. The tide has. It's already licking the third step down."]),
  brazier: ["Orlov's coal brazier, banked high. He feeds it the way other men feed a grudge.", 'The coals have burned down to a red heart. He has been here a while.'],
  orlov: (s) => (f(s, 'dawn') ? ['Orlov stands by his brazier with his hat in his hand. He has not looked away from the tower since it started counting.']
    : ['Warden Orlov, tall as the lamp-post and about as movable. He keeps the fire and the count, and a memory like a tide-table.', 'He is watching the tower. He has been watching it all night.']),
  skiff: (s) => (f(s, 'tookHandle') ? ['The skiff knocks at the quay. The winch looks bare without its handle, like a man without his hat.']
    : ['A harbor skiff, tarred and patched. The brass winch on her bow post has a square socket, and no handle.']),
  sluice: (s) => (f(s, 'dawn') ? ['The gate is down and the tide is out. The wheel turns easy.'] : f(s, 'sluiceOpen') ? ["The gate stands open a hand's breadth. The wheel turns easy now."]
    : ['A brass wheel the size of a cartwheel, pinned to its post with a square-headed bolt. The bolt is rusted in.', 'Same bolt. Same rust. It wants a square socket and a certain amount of spite.']),
  notice: ["TIDE LEDGER: 'Spring tide at the fourth bell. The gate must close before the water tops the third step.'", "A smaller notice: 'CISTERN AIR-VALVE. To be kept oiled. A dry valve is a drowned cellar.'", "The postscript, in a cramped hand: 'The tower's tide-lock answers to the bell's true note. — A.'"],
  arch: ["The archway to Master Anselm's Bell-Foundry. Warm air comes out of it, smelling of beeswax."],
  steps: ['Steps down to the Sunken Cistern. The cold coming up smells of salt and old stone.'],
  door: (s) => (f(s, 'lockOpen') ? ['The tide-lock stands open. The stair inside smells of salt and old oil.']
    : ['The tower door. Its tide-lock is a bronze ear with a bell cast into it, and it is not listening.', 'Still not listening.']),
  lamp: ['A quay lantern, moth-rimmed. The wick is trimmed as square as a ruler.'],
  // Bell-Foundry
  bell: (s) => (f(s, 'dawn') ? ['The bell is still humming in the tower. I can feel it in the stones.', 'Go on up and listen to it. Somebody should.']
    : f(s, 'bellRung') ? ['The bell still hums. I can feel it in my teeth.']
    : f(s, 'clapperIn') ? ['The clapper hangs in it now, but a cracked bell only clanks. It needs its true note.']
      : ["The Tide-Bell hangs from the beam on two chains. There's a crack in its lip you could lose a finger in, and no clapper.", 'No clapper. A bell without a tongue is just a very heavy hat.']),
  bench: (s) => (f(s, 'tookOil') ? ["The bench. The magnifier is set to the height of a small person. Tamsin's, then."]
    : ["Master Anselm's workbench. A magnifier on a brass arm, half a gear train, and a lamp-oil flask with Tamsin's handwriting on the label."]),
  chest: (s) => (f(s, 'chestOpen') ? ['The chest stands open. It smells of camphor and the inside of a ship.']
    : ['An iron-bound sea-chest, locked. The lock plate is worn bright where a key has turned a thousand times.', 'Still locked. The keyhole is the patient kind.']),
  rack: (s) => (f(s, 'bellRung') ? ['Every rod on the rack is humming. The empty hook hums too.']
    : f(s, 'tookFork') ? ['The rods are all here but one. The empty hook looks reproachful.']
      : ['The resonance rack: bronze rods tuned to every bell in the harbor. One hook is empty. Its tag reads TIDE-BELL.']),
  chalk: ["Tamsin's chalk. 'VALVE WEEPING GREEN? oil + patience.'", "'A cracked bell still sings if you find its TRUE NOTE. The fork knows.'", 'A drawing of a bell, a wave, and a small moon with a face on it. Tamsin draws the moon angry.'],
  forge: ["The forge is banked but breathing. Anselm never lets it die; he says a dead forge takes a week to argue back.", 'The coals glow the same deep orange as the Salt Clock\'s dial. Everything in Veyra runs on the same fire.'],
  fdoor: ['The way out to the quay. The night is the color of the inside of a shell.'],
  // Sunken Cistern
  mural: ['A carved wall, older than the harbor. Three figures: a gull over a rising sun, an anchor under a high sun, a moon over a setting one.', 'Under each, in letters worn nearly smooth: GULL · DAWN. ANCHOR · NOON. MOON · DUSK.', 'Below it all, a wave with a clock in it. The first Veyrans did not count the tide. They listened to it.'],
  valve: (s) => (f(s, 'drained') ? ['The valve stands open. The pipe ticks as it cools.']
    : f(s, 'valveOpen') ? ['The valve turns. Air is hissing into the cistern like a held breath let go.']
      : ['A brass air-valve on a pipe, crusted green. It lets the cistern breathe. It is not breathing.', 'Weeping green, seized solid. Oil and patience, Tamsin says. I have one of those.']),
  satchel: (s) => (f(s, 'tookKey') ? ['The note is still there. The north pier is still two inches out. Somebody should tell him.']
    : f(s, 'drained') ? ["The surveyor's satchel. Inside: a brass key, a sodden tide-table, and a note that says 'Tell Orlov the north pier is two inches out.'"]
      : ["There is a satchel under the water, slumped against the column like a man asleep. The flood year took the surveyor and his bag both.", "It'll keep. Everything down here keeps."]),
  mirror0: ['A salt crystal in a bronze gimbal, a gull cast on its plinth. The plinth\'s pointer shows where it faces.'],
  mirror1: ['A salt crystal in a bronze gimbal, an anchor cast on its plinth. Someone polished the flukes. A sailor, probably.'],
  mirror2: ["A salt crystal in a bronze gimbal, a moon cast on its plinth. The moon is the only one of the three that looks like it's watching me."],
  vault: (s) => (f(s, 'tookPrism') ? ["An empty pedestal. The stone where the prism stood is still warm. I don't think that's possible."]
    : f(s, 'vaultOpen') ? ['The vault stands open. On a stone pedestal: a prism of amber, holding a little of every lantern in Veyra.']
      : ["The Prism Vault. A bronze door with a crystal lens in its heart: a light-lock. It opens for light, or not at all.", 'The lens is dark. Three mirrors, one lens. The mural knows how.']),
  cstairs: ['Steps up to the quay. The night air comes down them like cold water.'],
  // Lantern Belfry
  escapement: (s) => (f(s, 'dawn') ? ['Tick. Tock. The wheel turns the way the sea turns.']
    : f(s, 'anchorIn') ? ['The anchor sits in its pivot like it never left. The wheel wants to move. It wants the light.']
      : ["The Salt Clock's escapement: a great bronze wheel, a pinion, a pendulum. Where the anchor should ride there is a clean gap and a smear of old grease.", 'No anchor. The wheel could spin free until the end of the world and never tick once.']),
  cradle: (s) => (f(s, 'prismIn') ? (f(s, 'shuttersOpen') ? ["The prism sits in the cradle. The lantern's beam goes in amber and comes out time."] : ['The prism sits in the cradle, dark. It wants the light.'])
    : ['The prism cradle: a brass claw, scorched where the Amber Prism used to sit. It has been empty since the storm warnings.', 'Empty. The scorch mark is the exact shape of the prism. A cradle remembers.']),
  crank: (s) => (f(s, 'shuttersOpen') ? ['The shutters are up. The whole harbor is in the room.']
    : ['The storm-shutter crank. Its square socket is bare, and the shutters have been down since the storm.', 'Bare socket. The shutters are barred by nothing but the lack of a handle.']),
  glantern: ['The Great Lantern: a lens the size of a cartwheel. When the shutters are up, its beam crosses the room to the cradle.', 'The lens is clean. Somebody has been polishing a light nobody can see.'],
  view: (s) => (f(s, 'dawn') ? ['Dawn on Veyra. The sea lies down like a dog that has been told to stay.']
    : ['Veyra Harbor from the top of the Salt Clock. Roofs, masts, one brazier on the quay, and a sea the color of a bruise.', 'The water is over the second step. It has maybe an hour.']),
  bstairs: ['The stair down to the quay. It goes on for a long time.'],
};
/** The observation for the next look at `id`: each look reveals the next one. */
export function lookText(st, id) {
  const obs = LOOKS[id];
  if (!obs) return 'Nothing worth the candle.';
  const list = typeof obs === 'function' ? obs(st) : obs;
  return list[Math.min(st.seen[id] ?? 0, list.length - 1)];
}

// ---- Warden Orlov
export const TOPICS = [
  { id: 'clock', label: 'The Salt Clock' },
  { id: 'gate', label: 'The tide-gate' },
  { id: 'bell', label: 'The Tide-Bell' },
  { id: 'cistern', label: 'The cistern' },
  { id: 'harbor', label: 'About Veyra' },
  { id: 'hint', label: 'What should I do?' },
  { id: 'bye', label: 'Goodbye' },
];
const FIRST = [
  'Maren. Good. Somebody in this harbor who can tell a tick from a tock.',
  'The Salt Clock stopped at ten past four and took the tide-gate with it. At the fourth bell the water goes over the third step, and the lower harbor with it.',
  "I'm the Warden. I keep the fire and I keep the count. You'll want to look at the clock.",
];
const REPLIES = {
  clock: (s) => (f(s, 'dawn') ? ['There it is. The count. I had forgotten how it sounds.', 'Your master would have said something about the light. He always did.']
    : f(s, 'prismIn') ? ['The prism is in its cradle, then. I can see the glow from here.', 'It wants the light now. The anchor, the shutters, and then let it count.']
    : f(s, 'tookPrism') ? ['That glow on your belt. Is that the Amber Prism? Do not tell me you opened the vault.', '…Actually, tell me. Tell me everything. Start with my grandmother\'s mirrors.']
    : f(s, 'bellRung') ? ['I heard it. The true note. The whole tower rang like a glass.', "The clock is still stopped, mind. But the door is open to you now."]
      : recalls(s, 'inspected', 'clock') ? ["You've seen the hands, then. Ten past four. It has been holding its breath for three hours.", "It keeps time by light: a lantern's beam through a prism of amber, and the prism's turning ticks the wheel. Tick, tock, tide."]
        : ['My grandfather wound it. Your old master Anselm rebuilt the escapement.', "A lantern's beam falls through a prism of amber, and the prism's turning ticks the wheel. Tick, tock, tide.", 'It stopped at ten past four. I looked. You would have looked too.']),
  gate: (s) => (f(s, 'dawn') ? ['The gate came down on its own, the way it was built to. The water has gone back to the sea.', 'That is the whole trick of it. Tick, tock, tide.']
    : f(s, 'drained') ? ['The gate is open and the cistern is empty. I heard it glug from here. Half the gulls in Veyra went up at once.', 'When the clock runs, the gate comes down on its own. That is the whole trick of it.']
    : f(s, 'sluiceOpen') ? ['I heard the gate groan. Water still not moving, is it?', "Anselm always said a cistern is a bottle. No air in, no water out. There is an air-valve down there, if it hasn't wept itself shut."]
      : f(s, 'took', 'winch') ? ["You've got the skiff's handle on your belt. Don't wave it at me. I'm not a bolt.", "The wheel's been pinned since the last gale. Square-headed pin, rusted in. That handle is the only square socket on the quay."]
        : ["The sluice wheel's been pinned since the last gale. Square-headed pin, rusted in.", "There's not a socket on this quay that fits it but the skiff's winch. Don't lose it. It's older than both of us."]),
  bell: (s) => (f(s, 'dawn') ? ['The bell is still humming in the tower. I can feel it in the stones.', 'Go on up and listen to it. Somebody should.']
    : f(s, 'bellRung') ? ['That was the true note. I have not heard it since I was shorter than the brazier.', "The tower's tide-lock only ever opens for the bell. Go on up. I'll keep the fire."]
    : f(s, 'clapperIn') ? ["Clapper's in, is it? I can see it from here. It only clanks, doesn't it?", recalls(s, 'took', 'fork') ? 'A cracked bell still sings if you find its true note. Anselm\'s fork knows it. You have it on your belt.' : 'A cracked bell still sings if you find its true note. Anselm\'s fork knows it. It hangs on the rack.']
      : f(s, 'chestOpen') ? ["You got into the chest. Then you've found the clapper, and the anchor, if Anselm was kind.", 'He kept the heart of everything under one lock. He trusted you with the key in the end. The surveyor carried it for him.']
        : f(s, 'took', 'fork') ? ['A tuning fork. Anselm\'s. He swore a cracked bell still sings if you find its true note.', "The bell's clapper is in his sea-chest. The key went down with the surveyor, in the flood year."]
          : ["The Tide-Bell hangs in the foundry with its clapper locked away. Anselm's chest, Anselm's key.", 'He said the bell was not to be woken for less than the sea. I would say the sea is asking.']),
  cistern: (s) => (f(s, 'dawn') ? ["The old woman's mirrors are still throwing the light. I can see it on the quay wall from here.", 'She would have said the gulls told you. Maybe they did.']
    : f(s, 'prismIn') ? ['The prism is up in the cradle. I can see the glow from here.', 'Mind the anchor, Maren. A wheel with nothing to hold it only spins.']
    : f(s, 'tookPrism') ? ["Amber. I'd forgotten it could look like that.", 'Take it up the tower. And Maren: fit the anchor before the prism. A wheel with nothing to hold it only spins.']
    : f(s, 'vaultOpen') ? ["The vault. My grandmother's mirrors. You've made them sing?", "Then take the prism, girl. It's older than the harbor, and it has been in the dark long enough."]
      : recalls(s, 'inspected', 'mural') ? ['You read the old woman\'s wall. My grandmother carved that, the year the clock was raised.', 'Gull to the dawn, she said. Gulls knew the tide before clocks did. She set the mirrors so, and nobody has moved them since.']
        : f(s, 'drained') ? ["The cistern's dry. I heard it. The surveyor's satchel will be lying where he left it, by the east column.", "He kept the foundry key in it. He kept everything in it. The north pier is still two inches out, if you read his notes."]
          : f(s, 'valveOpen') ? ['The valve is free? Then open the gate wheel, before the tide does it for you.']
            : ["The old surveyor's satchel went down with him in the flood year. Never came up.", "It's down there still, if the water ever lets you reach it. The steps are past the archway."]),
  harbor: (s) => ['Veyra was built on a tide, not a river. Everything here floats or waits.', "Your master used to say the harbor is the only clock in the world that winds itself. He meant the sea. He was wrong.",
    ...(s.ledger.talks > 3 ? ['You ask more questions than Anselm did. He only asked the ones he already knew the answer to.'] : [])],
  bye: (s) => (f(s, 'dawn') ? ['Go on, Maren. Go and watch it.'] : f(s, 'bellRung') ? ["Go on up. I'll be here, being warm."] : ['Keep the fire. Keep the count. Go on.']),
};
/** Orlov's opening lines; what he has noticed about Maren decides which ones. */
export function orlovGreeting(st) {
  if (!st.ledger.talks) return FIRST;
  if (f(st, 'dawn')) return ['There it is. The count. I had forgotten how it sounds.', 'Go on up and watch it, Maren. Somebody should.'];
  if (f(st, 'bellRung')) return ['There she is. I heard it from here: the true note. The tower\'s lock will have heard it too.'];
  if (f(st, 'drained')) return ['I heard the cistern glug from here. Half the gulls in Veyra went up at once.'];
  if (f(st, 'sluiceOpen') || f(st, 'valveOpen')) return ["You've been busy. I can hear it in the stones."];
  if (recalls(st, 'took', 'winch')) return ["You've got the skiff's handle on your belt. Don't wave it at me. I'm not a bolt."];
  return ["Back again. Good. The tide's not waiting, but it's polite enough to ask twice."];
}
export function orlovReply(st, topic) {
  if (topic === 'hint') return [hintFor(st)];
  return (REPLIES[topic] ?? REPLIES.harbor)(st);
}

// One hint per step of the chain, in Orlov's voice: `progress()` picks the first unfinished step.
const HINTS = [
  "The sluice wheel's pinned. The skiff's winch has the only square socket on the quay. Start there.",
  'Take the winch handle to the sluice wheel. Square socket, square pin.',
  'The chalk slate in the foundry. Tamsin writes everything down, mostly in the wrong order. Something about valves and oil.',
  "The cistern's air-valve is weeping green. Oil, Maren. Lamp-oil and patience. There is a flask on Anselm's bench.",
  'Open the gate wheel and the air-valve both. A bottle needs air to pour.',
  "The surveyor's satchel is lying in the cistern now that the water's gone. He kept the foundry chest key in it.",
  'The resonance rack in the foundry. There is a fork on it with the bell\'s name on it.',
  'The sea-chest in the foundry. The key was the surveyor\'s.',
  'The bell wants its clapper. It has been in that chest since the storm.',
  "Clapper's in, but a cracked bell only clanks. Find its true note. The fork knows.",
  "The mural, Maren. Three figures, three mirrors. The old woman didn't carve riddles. She carved instructions.",
  "The vault's open. Take the prism. Carefully. It's older than the harbor.",
  "The tower door's open. The escapement wants its anchor before anything else.",
  'The storm shutters are down. The crank has lost its handle, and you know where the only square socket is.',
  'Seat the prism in the cradle. Let the light do the rest.',
  "It's ticking. I can hear it from here. Go and watch it, Maren.",
];
export function hintFor(st) { return HINTS[progress(st) < 0 ? HINTS.length - 1 : progress(st)]; }

// ---- the ending
export const ENDING = [
  "The prism catches the lantern's beam and throws it through the escapement. The anchor bites. The wheel turns.",
  'Tick.',
  'Tock.',
  'Far below, the tide-gate comes down on its own, the way it was built to. The water stops climbing.',
  "MAREN! It's counting! The gate is coming down!",
  'I hear it, Orlov. I hear it.',
  'The storm goes east. Dawn comes up over Veyra like a held breath let go.',
];
export const FINALE = { title: 'The Salt Clock of Veyra', line: 'keeps time again', thanks: 'Thank you for playing' };
