// The armies. Each race maps the six chess pieces to animated 3D models (free CC0/CC-BY models, see CREDITS.txt).
// h = height in board squares, tint = colour multiplier, wide = extra width (for stocky races), fly = hover height.
// unlock: how the army is earned. Nothing but Classic is free.
const P = (m, h, o) => Object.assign({ m, h }, o || {});

export const RACES = [
  { id: 'classic', name: 'Classic Wood', tier: 'Starter', desc: 'Carved ivory and ebony. Every champion starts here.', unlock: { type: 'free' }, cry: 'human', classic: true },
  {
    id: 'kingdom', name: 'Kingdom of Men', tier: 'Common', desc: 'Knights in steel and nobles in velvet, sworn to the crown.', cry: 'human', unlock: { type: 'gold', cost: 600 },
    pieces: { k: P('king_2', 1.25), q: P('animated_woman_2', 1.15), r: P('kk_knight', 1.05, { wide: 1.1 }), b: P('adventurer', 1.05), n: P('white_horse', 0.95), p: P('soldier', 0.85) },
  },
  {
    id: 'barbarians', name: 'Barbarian Clans', tier: 'Common', desc: 'Axes, furs and a war cry you can hear across the valley.', cry: 'human', unlock: { type: 'gold', cost: 700 },
    pieces: { k: P('kk_barbarian', 1.25, { wide: 1.1 }), q: P('animated_woman_3', 1.1, { tint: '#d9b08c' }), r: P('big_arm', 1.1), b: P('character_animated', 1.0), n: P('bull', 0.9), p: P('kk_barbarian', 0.8) },
  },
  {
    id: 'wizards', name: 'Circle of Wizards', tier: 'Rare', desc: 'Staff, spell and storm. The arcane orders march to war.', cry: 'human', unlock: { type: 'gold', cost: 1100 },
    pieces: { k: P('animated_wizard', 1.25), q: P('witch', 1.15), r: P('kk_mage', 1.1, { wide: 1.1 }), b: P('wizard_2', 0.95), n: P('alpaca', 0.95, { tint: '#b9a6ff' }), p: P('kk_mage', 0.8) },
  },
  {
    id: 'undead', name: 'Undead Legion', tier: 'Rare', desc: 'Bones that will not rest, led by a necromancer king.', cry: 'undead', unlock: { type: 'campaign', chapter: 3, cost: 1400 },
    pieces: { k: P('kk_skeleton_mage', 1.25), q: P('skeleton_3', 1.15), r: P('kk_skeleton_warrior', 1.1, { wide: 1.1 }), b: P('ghost_skull', 0.95, { fly: 0.25 }), n: P('horse_3', 0.95, { tint: '#d8d2c0' }), p: P('kk_skeleton_minion', 0.8) },
  },
  {
    id: 'orcs', name: 'Orc Warhost', tier: 'Rare', desc: 'Green-skinned raiders who fight for the joy of it.', cry: 'orc', unlock: { type: 'campaign', chapter: 2, cost: 1300 },
    pieces: { k: P('orc', 1.3, { wide: 1.15 }), q: P('orc', 1.15, { tint: '#ffcfa0' }), r: P('giant', 1.2), b: P('orc_enemy', 1.0), n: P('wolf_2', 0.9), p: P('goblin', 0.8) },
  },
  {
    id: 'woodelves', name: 'Wood Elves', tier: 'Rare', desc: 'Silent archers of the old forest, riding white stags.', cry: 'human', unlock: { type: 'gold', cost: 1500 },
    pieces: { k: P('kk_rogue_hooded', 1.25, { tint: '#9be07a' }), q: P('hooded_adventurer', 1.15, { tint: '#aef0a0' }), r: P('kk_rogue_hooded', 1.1, { tint: '#7fc06a', wide: 1.1 }), b: P('animated_woman', 1.05, { tint: '#b6f2b0' }), n: P('stag', 1.0), p: P('kk_rogue', 0.8, { tint: '#a8e08a' }) },
  },
  {
    id: 'nightelves', name: 'Night Elves', tier: 'Epic', desc: 'Moon-blessed hunters who strike from the shadows.', cry: 'human', unlock: { type: 'gold', cost: 2200 },
    pieces: { k: P('kk_rogue_hooded', 1.25, { tint: '#9b8cff' }), q: P('witch', 1.15, { tint: '#b9a8ff' }), r: P('kk_rogue', 1.1, { tint: '#8070e0', wide: 1.1 }), b: P('hooded_adventurer', 1.05, { tint: '#a090ff' }), n: P('deer', 1.0, { tint: '#8c7cff' }), p: P('kk_rogue', 0.8, { tint: '#a99cff' }) },
  },
  {
    id: 'dwarves', name: 'Dwarven Holds', tier: 'Rare', desc: 'Short, stubborn and armoured head to toe, riding war boars.', cry: 'human', unlock: { type: 'campaign', chapter: 4, cost: 1600 },
    pieces: { k: P('kk_knight', 1.0, { wide: 1.45, tint: '#ffd27a' }), q: P('kk_barbarian', 0.95, { wide: 1.4, tint: '#ffcf9a' }), r: P('kk_knight', 0.95, { wide: 1.55, tint: '#c9a46a' }), b: P('kk_mage', 0.9, { wide: 1.4, tint: '#e8c48a' }), n: P('pig', 0.75, { wide: 1.2, tint: '#8a6a50' }), p: P('kk_barbarian', 0.7, { wide: 1.4, tint: '#e0b080' }) },
  },
  {
    id: 'goblins', name: 'Goblin Rabble', tier: 'Common', desc: 'Sneaky, greedy, and far too many of them.', cry: 'monster', unlock: { type: 'campaign', chapter: 1, cost: 800 },
    pieces: { k: P('goblin', 1.1, { tint: '#ffe08a' }), q: P('goblin', 1.0, { tint: '#ffb0c0' }), r: P('enemy_large', 1.1), b: P('skull_enemy', 0.9), n: P('rat', 0.85), p: P('goblin', 0.7) },
  },
  {
    id: 'demons', name: 'Demon Horde', tier: 'Epic', desc: 'Fire, horns and fury from the burning pit.', cry: 'monster', unlock: { type: 'campaign', chapter: 7, cost: 2600 },
    pieces: { k: P('demon_2', 1.3), q: P('blue_demon', 1.15), r: P('demon', 1.2), b: P('demon_3', 1.0, { fly: 0.25 }), n: P('dragon_2', 0.95, { fly: 0.3 }), p: P('enemy_small', 0.75, { fly: 0.2 }) },
  },
  {
    id: 'dragonkin', name: 'Dragonkin', tier: 'Legendary', desc: 'Wyrms and wyverns. Only true champions command them.', cry: 'beast', unlock: { type: 'achievement', id: 'champion' },
    pieces: { k: P('dragon_evolved', 1.35, { fly: 0.2 }), q: P('dragon', 1.2, { fly: 0.25 }), r: P('enemy_large', 1.2, { tint: '#ff8a6a' }), b: P('demon_3', 1.0, { tint: '#ffb070', fly: 0.25 }), n: P('dragon_2', 1.0, { fly: 0.3 }), p: P('dino', 0.75, { tint: '#ff9a7a' }) },
  },
  {
    id: 'pirates', name: 'Pirate Crews', tier: 'Rare', desc: 'Sea dogs, shark-folk and a captain with one good eye.', cry: 'human', unlock: { type: 'gold', cost: 1400 },
    pieces: { k: P('pirate_captain', 1.25), q: P('anne', 1.15), r: P('sharky', 1.15), b: P('mako', 1.05), n: P('shark_2', 0.9, { fly: 0.25 }), p: P('henry', 0.85) },
  },
  {
    id: 'ninjas', name: 'Shadow Clan', tier: 'Rare', desc: 'Masked warriors who move without a sound.', cry: 'human', unlock: { type: 'campaign', chapter: 5, cost: 1500 },
    pieces: { k: P('ninja', 1.25, { tint: '#ff9a9a' }), q: P('ninja', 1.15, { tint: '#c8a0ff' }), r: P('ninja', 1.15, { wide: 1.2, tint: '#8a8a8a' }), b: P('ninja_2', 0.95), n: P('fox', 0.85), p: P('ninja', 0.8) },
  },
  {
    id: 'frost', name: 'Frost Giants', tier: 'Epic', desc: 'Yetis and ice beasts from the frozen north.', cry: 'beast', unlock: { type: 'gold', cost: 2400 },
    pieces: { k: P('yeti_2', 1.35), q: P('yeti_3', 1.1, { tint: '#bfe8ff' }), r: P('yeti', 1.25), b: P('ghost', 1.0, { tint: '#bfe8ff', fly: 0.25 }), n: P('husky', 0.9), p: P('yeti_3', 0.75) },
  },
  {
    id: 'dinos', name: 'Primal Tribe', tier: 'Epic', desc: 'The thunder lizards of a lost age.', cry: 'beast', unlock: { type: 'campaign', chapter: 8, cost: 2800 },
    pieces: { k: P('t_rex', 1.35), q: P('parasaurolophus', 1.15), r: P('stegosaurus', 1.05, { wide: 1.2 }), b: P('triceratops', 1.0), n: P('velociraptor', 0.95), p: P('dino', 0.75) },
  },
  {
    id: 'fungal', name: 'Fungal Court', tier: 'Rare', desc: 'A kingdom of mushrooms ruled from a toadstool throne.', cry: 'cute', unlock: { type: 'gold', cost: 1200 },
    pieces: { k: P('mushroom_king', 1.25), q: P('mushnub_evolved', 1.1), r: P('goleling_evolved', 1.15, { fly: 0.2 }), b: P('mushnub', 0.9), n: P('frog_2', 0.8), p: P('mushnub', 0.7) },
  },
  {
    id: 'critters', name: 'Wild Critters', tier: 'Common', desc: 'Furry, fuzzy and surprisingly fierce.', cry: 'cute', unlock: { type: 'gold', cost: 900 },
    pieces: { k: P('monkroose', 1.2), q: P('bunny', 1.1), r: P('panda', 1.1, { wide: 1.15 }), b: P('cactoro', 1.0), n: P('fox', 0.85), p: P('rabbit', 0.75) },
  },
  {
    id: 'slimes', name: 'Slime Kingdom', tier: 'Common', desc: 'Squishy, bouncy and impossible to stop.', cry: 'cute', unlock: { type: 'gold', cost: 1000 },
    pieces: { k: P('slime_enemy', 1.05, { tint: '#ffd76a' }), q: P('pink_slime', 0.95), r: P('green_spiky_blob', 1.0), b: P('green_blob', 0.9), n: P('frog', 0.95), p: P('slime', 0.6) },
  },
  {
    id: 'robots', name: 'Iron Automatons', tier: 'Epic', desc: 'Clockwork soldiers and walking war machines.', cry: 'alien', unlock: { type: 'campaign', chapter: 9, cost: 3000 },
    pieces: { k: P('mech', 1.3), q: P('animated_robot', 1.15), r: P('mech_3', 1.2), b: P('robot_enemy_large', 1.0), n: P('mech_2', 1.0), p: P('robot_enemy', 0.75) },
  },
  {
    id: 'aliens', name: 'Star Voyagers', tier: 'Epic', desc: 'Visitors from beyond the sky, curious about this "chess".', cry: 'alien', unlock: { type: 'gold', cost: 3200 },
    pieces: { k: P('alien', 1.25), q: P('alien_3', 1.15), r: P('astronaut_4', 1.15, { wide: 1.15 }), b: P('sci_fi_character', 1.05), n: P('alien_2', 0.95), p: P('astronaut', 0.8) },
  },
  {
    id: 'barnyard', name: 'Barnyard Rebels', tier: 'Common', desc: 'The farm animals have had enough.', cry: 'cute', unlock: { type: 'achievement', id: 'games50' },
    pieces: { k: P('bull', 1.15), q: P('chicken_2', 1.0), r: P('donkey', 1.05), b: P('sheep', 0.9), n: P('horse', 0.95), p: P('chicken', 0.6) },
  },
  {
    id: 'swarm', name: 'The Swarm', tier: 'Epic', desc: 'Stingers, fangs and a thousand legs.', cry: 'bug', unlock: { type: 'gold', cost: 2600 },
    pieces: { k: P('bee_enemy', 1.1, { fly: 0.25 }), q: P('wasp', 1.05, { fly: 0.3 }), r: P('spider', 1.0, { wide: 1.2 }), b: P('armabee_evolved', 1.0, { fly: 0.2 }), n: P('snake', 0.8), p: P('armabee', 0.7, { fly: 0.15 }) },
  },
  {
    id: 'spirits', name: 'Restless Spirits', tier: 'Legendary', desc: 'Wisps and phantoms. Earned by solving puzzles in the dark.', cry: 'undead', unlock: { type: 'achievement', id: 'puzzles50' },
    pieces: { k: P('ghost_skull', 1.2, { fly: 0.3 }), q: P('ghost', 1.15, { fly: 0.3 }), r: P('goleling', 1.1, { fly: 0.2 }), b: P('hywirl', 1.0, { fly: 0.25 }), n: P('bat', 0.85, { fly: 0.35 }), p: P('enemy_flying', 0.7, { fly: 0.25 }) },
  },
  {
    id: 'zombies', name: 'Shambling Horde', tier: 'Rare', desc: 'They are slow. They are hungry. They never stop.', cry: 'undead', unlock: { type: 'campaign', chapter: 6, cost: 1700 },
    pieces: { k: P('zombie', 1.25), q: P('zombie_2', 1.15), r: P('zombie_3', 1.15, { wide: 1.2 }), b: P('zombie_half', 1.0), n: P('wolf', 0.85, { tint: '#9ab08a' }), p: P('animated_zombie', 0.8) },
  },
  {
    id: 'skyfolk', name: 'Sky Fliers', tier: 'Rare', desc: 'Birds, bats and puffballs that rule the clouds.', cry: 'cute', unlock: { type: 'gold', cost: 1300 },
    pieces: { k: P('alpaking_evolved', 1.2, { fly: 0.2 }), q: P('glub_evolved', 1.1, { fly: 0.25 }), r: P('dragon', 1.05, { tint: '#9fd8ff', fly: 0.2 }), b: P('birb', 0.9), n: P('pigeon', 0.85), p: P('glub', 0.65, { fly: 0.15 }) },
  },
];
export const raceById = (id) => RACES.find((r) => r.id === id) || RACES[0];
export const TIER_COLORS = { Starter: '#b0a090', Common: '#8bc34a', Rare: '#42a5f5', Epic: '#ab47bc', Legendary: '#ffb300' };
