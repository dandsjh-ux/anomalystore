// All game content: characters, words (with phonics graphemes), monster words, nights, upgrades, narration.
// Pure data (no DOM) so tools/gen-audio.mjs can import it too.

export const CHARACTERS = [
  { id: 'puppy', name: 'Blue Puppy', voice: 1.15, h: 1.56, paw: '#5b8fd6' },
  { id: 'cat', name: 'Green Cat', voice: 1.35, h: 1.56, paw: '#7cbf74' },
  { id: 'fox', name: 'Orange Fox', voice: 1.05, h: 1.6, paw: '#e8823a' },
  { id: 'duck', name: 'Yellow Duck', voice: 1.5, h: 1.48, paw: '#f2c83a' },
  { id: 'bear', name: 'Pink Bear', voice: 0.85, h: 1.6, paw: '#e8a0b8' },
  { id: 'frog', name: 'Yellow Frog', voice: 0.95, h: 1.5, paw: '#e6cf4a' },
  { id: 'bat', name: 'Purple Bat', voice: 1.6, h: 1.5, paw: '#8e72c4' },
  { id: 'sheep', name: 'White Sheep', voice: 1.25, h: 1.54, paw: '#efe8dc' },
];

// grapheme -> phoneme clip key (audio/ph_<key>.mp3)
const GMAP = { c: 'k', ck: 'k', gg: 'g', ll: 'l', ss: 's', ff: 'f' };
export const phonemeOf = (g) => GMAP[g] || g;

// tier 1: CVC (single letter sounds), tier 2: digraphs, tier 3: blends
// g = graphemes (one sound button each), p = optional phoneme override, icon = Twemoji codepoint
export const WORDS = [
  { w: 'hat', g: 'h a t', icon: '1f3a9', tier: 1 },
  { w: 'cup', g: 'c u p', icon: '2615', tier: 1 },
  { w: 'pen', g: 'p e n', icon: '1f58a', tier: 1 },
  { w: 'map', g: 'm a p', icon: '1f5fa', tier: 1 },
  { w: 'nut', g: 'n u t', icon: '1f95c', tier: 1 },
  { w: 'pot', g: 'p o t', icon: '1f36f', tier: 1 },
  { w: 'box', g: 'b o x', icon: '1f4e6', tier: 1 },
  { w: 'tin', g: 't i n', icon: '1f96b', tier: 1 },
  { w: 'bat', g: 'b a t', icon: '1f3cf', tier: 1 },
  { w: 'cap', g: 'c a p', icon: '1f9e2', tier: 1 },
  { w: 'egg', g: 'e gg', icon: '1f95a', tier: 1 },
  { w: 'pin', g: 'p i n', icon: '1f4cc', tier: 1 },
  { w: 'bag', g: 'b a g', icon: '1f45c', tier: 1 },
  { w: 'sock', g: 's o ck', icon: '1f9e6', tier: 1 },

  { w: 'fish', g: 'f i sh', icon: '1f41f', tier: 2 },
  { w: 'chips', g: 'ch i p s', icon: '1f35f', tier: 2 },
  { w: 'chick', g: 'ch i ck', icon: '1f425', tier: 2 },
  { w: 'corn', g: 'c or n', icon: '1f33d', tier: 2 },
  { w: 'soap', g: 's oa p', icon: '1f9fc', tier: 2 },
  { w: 'book', g: 'b oo k', p: 'b oo_s k', icon: '1f4d5', tier: 2 },
  { w: 'jar', g: 'j ar', icon: '1fad9', tier: 2 },
  { w: 'coin', g: 'c oi n', icon: '1fa99', tier: 2 },
  { w: 'torch', g: 't or ch', icon: '1f526', tier: 2 },
  { w: 'boat', g: 'b oa t', icon: '26f5', tier: 2 },
  { w: 'light', g: 'l igh t', icon: '1f4a1', tier: 2 },
  { w: 'fork', g: 'f or k', icon: '1f374', tier: 2 },
  { w: 'coat', g: 'c oa t', icon: '1f9e5', tier: 2 },
  { w: 'car', g: 'c ar', icon: '1f697', tier: 2 },

  { w: 'milk', g: 'm i l k', icon: '1f95b', tier: 3 },
  { w: 'crab', g: 'c r a b', icon: '1f980', tier: 3 },
  { w: 'drum', g: 'd r u m', icon: '1f941', tier: 3 },
  { w: 'gift', g: 'g i f t', icon: '1f381', tier: 3 },
  { w: 'tent', g: 't e n t', icon: '26fa', tier: 3 },
  { w: 'frog', g: 'f r o g', icon: '1f438', tier: 3 },
  { w: 'plant', g: 'p l a n t', icon: '1fab4', tier: 3 },
  { w: 'brush', g: 'b r u sh', icon: '1faa5', tier: 3 },
  { w: 'spoon', g: 's p oo n', icon: '1f944', tier: 3 },
  { w: 'clock', g: 'c l o ck', icon: '23f0', tier: 3 },
  { w: 'sweets', g: 's w ee t s', icon: '1f36c', tier: 3 },
  { w: 'flag', g: 'f l a g', icon: '1f6a9', tier: 3 },
  { w: 'plug', g: 'p l u g', icon: '1f50c', tier: 3 },
  { w: 'nest', g: 'n e s t', icon: '1faba', tier: 3 },
];

// nonsense "monster words" (like the alien words in the Year 1 phonics check)
export const MONSTER_WORDS = [
  { w: 'zof', g: 'z o f', tier: 1 }, { w: 'vap', g: 'v a p', tier: 1 }, { w: 'jid', g: 'j i d', tier: 1 },
  { w: 'keb', g: 'k e b', tier: 1 }, { w: 'hig', g: 'h i g', tier: 1 }, { w: 'mup', g: 'm u p', tier: 1 },
  { w: 'yot', g: 'y o t', tier: 1 }, { w: 'tep', g: 't e p', tier: 1 }, { w: 'fub', g: 'f u b', tier: 1 },
  { w: 'dax', g: 'd a x', tier: 1 }, { w: 'wem', g: 'w e m', tier: 1 }, { w: 'lom', g: 'l o m', tier: 1 },
  { w: 'chom', g: 'ch o m', tier: 2 }, { w: 'shap', g: 'sh a p', tier: 2 }, { w: 'thig', g: 'th i g', tier: 2 },
  { w: 'zeek', g: 'z ee k', tier: 2 }, { w: 'doop', g: 'd oo p', tier: 2 }, { w: 'jarp', g: 'j ar p', tier: 2 },
  { w: 'noik', g: 'n oi k', tier: 2 }, { w: 'foat', g: 'f oa t', tier: 2 }, { w: 'vorch', g: 'v or ch', tier: 2 },
  { w: 'shog', g: 'sh o g', tier: 2 },
  { w: 'blom', g: 'b l o m', tier: 3 }, { w: 'frib', g: 'f r i b', tier: 3 }, { w: 'sted', g: 's t e d', tier: 3 },
  { w: 'glup', g: 'g l u p', tier: 3 }, { w: 'trok', g: 't r o k', tier: 3 }, { w: 'spev', g: 's p e v', tier: 3 },
  { w: 'plim', g: 'p l i m', tier: 3 }, { w: 'grob', g: 'g r o b', tier: 3 }, { w: 'slep', g: 's l e p', tier: 3 },
  { w: 'crun', g: 'c r u n', tier: 3 },
];

export function parts(word) {
  const g = word.g.split(' ');
  const p = (word.p || word.g).split(' ').map(phonemeOf);
  return g.map((x, i) => ({ g: x, ph: p[i] }));
}

export const ALL_PHONEMES = (() => {
  const s = new Set();
  for (const w of [...WORDS, ...MONSTER_WORDS]) for (const x of parts(w)) s.add(x.ph);
  return [...s];
})();

// Difficulty per night. 8+ is endless "nightmare" that keeps scaling.
// tiers: word tiers used (weights), auto: narrator says the whole word after sounding out,
// choices: pictures in the tray, patience: seconds before a customer gives up (0 = no timer),
// darks: blackouts per night, noise: CCTV fuzz 0..1, tell: how often a disguised monster glitches,
// mword: chance a monster writes a monster word, swap: chance a customer turns into a monster in a blackout
const NIGHTS = [
  null,
  { customers: 4, tiers: { 1: 1 }, anomaly: 0, auto: true, choices: 3, patience: 0, darks: 0, noise: 0.12, tell: 3.5, mword: 0, swap: 0, scares: 0 },
  { customers: 5, tiers: { 1: 1 }, anomaly: 0.3, auto: true, choices: 4, patience: 0, darks: 1, noise: 0.22, tell: 5, mword: 0, swap: 0, scares: 1 },
  { customers: 5, tiers: { 1: 1 }, anomaly: 0.35, auto: true, choices: 4, patience: 0, darks: 1, noise: 0.3, tell: 8, mword: 0.7, swap: 0, scares: 1 },
  { customers: 6, tiers: { 1: 0.3, 2: 0.7 }, anomaly: 0.35, auto: false, choices: 4, patience: 70, darks: 1, noise: 0.38, tell: 12, mword: 0.6, swap: 0, scares: 2 },
  { customers: 6, tiers: { 1: 0.3, 2: 0.7 }, anomaly: 0.4, auto: false, choices: 5, patience: 60, darks: 2, noise: 0.46, tell: 0, mword: 0.5, swap: 0.5, scares: 2 },
  { customers: 6, tiers: { 2: 0.3, 3: 0.7 }, anomaly: 0.4, auto: false, choices: 5, patience: 55, darks: 2, noise: 0.52, tell: 0, mword: 0.5, swap: 0.5, scares: 2 },
  { customers: 7, tiers: { 2: 0.4, 3: 0.6 }, anomaly: 0.45, auto: false, choices: 6, patience: 50, darks: 2, noise: 0.6, tell: 0, mword: 0.5, swap: 0.6, scares: 3 },
];
export const STORY_NIGHTS = 7;
export function nightConfig(n) {
  if (n <= STORY_NIGHTS) return { ...NIGHTS[n], n };
  const k = n - STORY_NIGHTS; // nightmare scaling
  return {
    n, customers: Math.min(10, 7 + k), tiers: { 1: 0.2, 2: 0.35, 3: 0.45 }, anomaly: Math.min(0.6, 0.45 + 0.03 * k), auto: false,
    choices: 6, patience: Math.max(30, 48 - 3 * k), darks: Math.min(4, 2 + Math.floor(k / 2)), noise: Math.min(0.8, 0.62 + 0.03 * k),
    tell: 0, mword: 0.5, swap: 0.65, scares: 3, nightmare: true,
  };
}

// shop upgrades. kind: 'help' changes the game, 'deco' is decoration
export const UPGRADES = [
  { id: 'torch', icon: '1f526', price: [15], kind: 'help' },
  { id: 'heart', icon: '2764', price: [20, 35], kind: 'help' },
  { id: 'camera', icon: '1f4fa', price: [20, 35], kind: 'help' },
  { id: 'lamp', icon: '1f506', price: [15], kind: 'help' },
  { id: 'parrot', icon: '1f99c', price: [30], kind: 'help' },
  { id: 'cat', icon: '1f408-200d-2b1b', price: [35], kind: 'help' },
  { id: 'radio', icon: '1f4fb', price: [10], kind: 'deco' },
  { id: 'flowers', icon: '1f33b', price: [8], kind: 'deco' },
  { id: 'lights', icon: '2728', price: [12], kind: 'deco' },
  { id: 'balloons', icon: '1f388', price: [8], kind: 'deco' },
];

// narration (audio/<id>.mp3). Year 1: short, warm, simple.
export const LINES = {
  title: 'Welcome to Anomaly Store!',
  intro: 'You work in a shop. Give the customers what they want. But watch out for monsters!',
  choose: 'Choose a night.',
  nightmare: 'Nightmare night!',
  t_note: 'A customer! Look at their note. Tap the letters to hear the sounds.',
  t_blend: 'Tap the green button. Listen to the sounds. Then say the word!',
  t_find: 'Now find the picture. Tap it, then tap the tick to give it to them.',
  t_cam: 'Always check the camera first! Tap the TV.',
  t_cam_ok: 'They look OK. Give them what they want.',
  t_monster: 'Look! It is a monster! Never give monsters anything!',
  t_alarm: 'Press the red button to scare it away!',
  t_mword: 'Watch out! Monsters cannot spell. If the word is silly, it is a monster!',
  t_dark: 'Oh no! The lights went out! Tap the light switch, quick!',
  t_torch: 'Use your torch! Shine it on the eyes!',
  t_swap: 'The lights are back. Check the camera again!',
  t_read: 'Now you read the word! Sound it out, then find the picture.',
  t_hurry: 'Be quick! Customers do not like to wait.',
  t_static: 'The camera is fuzzy. Tap the TV to fix it!',
  t_parrot: 'Stuck? Tap the parrot. It will say the word.',
  good_1: 'Well done!',
  good_2: 'Great reading!',
  good_3: 'Yes! That is right!',
  good_4: 'Super shopkeeper!',
  wrong_1: 'That is not it. Sound it out again.',
  wrong_2: 'Try again. Listen to the sounds.',
  listen: 'Listen.',
  eaten: 'Oh no! A monster got you! Always check the camera.',
  eaten_word: 'Oh no! That was a monster word! Silly words mean monsters.',
  eaten_wait: 'Oh no! The monster got tired of waiting!',
  eaten_dark: 'Oh no! Something got you in the dark!',
  caught_1: 'You caught a monster!',
  caught_2: 'Monster gone! Good job!',
  wrong_alarm: 'Oh no! That was a real customer. Check the camera first.',
  bye_wait: 'Oh no! They got tired of waiting.',
  dark_fixed: 'Phew! The lights are back.',
  night_done: 'You made it to the morning! Well done!',
  game_over: 'Oh no! The monsters got you. Let us try again!',
  shop_open: 'Spend your coins! Tap a picture to hear what it does.',
  need_coins: 'You need more coins for that.',
  bought: 'You bought it!',
  up_torch: 'A torch. Shine it on the eyes when the lights go out.',
  up_heart: 'An extra heart. You can make one more mistake.',
  up_camera: 'A better camera. The TV will not be so fuzzy.',
  up_lamp: 'A big switch. The lights come back on faster.',
  up_parrot: 'A clever parrot. Tap it and it says the word.',
  up_cat: 'A shop cat. It hisses at monsters!',
  up_radio: 'A radio. It plays happy music.',
  up_flowers: 'Pretty flowers for your shop.',
  up_lights: 'Twinkly lights for your shop.',
  up_balloons: 'Balloons for your shop!',
};
const NUMS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
for (let i = 1; i <= STORY_NIGHTS; i++) LINES['night_' + i] = `Night ${NUMS[i]}.`;
