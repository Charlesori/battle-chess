// Legendary heroes: named kings and queens that replace your army's king or queen. Each one is earned,
// never handed out: by levels, campaign, achievements, online rank, the season pass, rare chests or a lot of gold.
// They wear a golden crown, glow with an aura and stand taller than ordinary pieces.
const H = (id, slot, name, title, m, h, tint, aura, unlock) => ({ id, slot, name, title, m, h, tint, aura, unlock });

export const HEROES = [
  // ---- kings
  H('arthor', 'k', 'Arthor the Lionheart', 'High King of the West', 'kk_knight', 1.45, '#fff2c0', '#ffd24a', { type: 'level', n: 5 }),
  H('grom', 'k', 'Grom Ironjaw', 'Warchief of the Red Steppe', 'orc', 1.5, '#ffb0a0', '#ff4a2a', { type: 'campaign', ch: 2 }),
  H('malakar', 'k', 'Malakar the Undying', 'Lich King', 'kk_skeleton_mage', 1.45, '#c8ffd8', '#5aff8a', { type: 'campaign', ch: 3 }),
  H('thorin', 'k', 'Thrain Stonebeard', 'Lord Under the Mountain', 'kk_barbarian', 1.25, '#ffe0b0', '#ffa83a', { type: 'campaign', ch: 4 }),
  H('kage', 'k', 'Kage the Silent', 'Master of the Hidden Hand', 'ninja', 1.4, '#c0b0ff', '#7a5aff', { type: 'campaign', ch: 5 }),
  H('azgoth', 'k', 'Azgoth', 'Prince of the Burning Pit', 'demon_3', 1.55, '#ffc0a0', '#ff3a1a', { type: 'campaign', ch: 7 }),
  H('rex', 'k', 'Rex Primeval', 'Tyrant of the Valley', 't_rex', 1.3, '#e8ffb0', '#b0ff4a', { type: 'campaign', ch: 8 }),
  H('cogsworth', 'k', 'Cogsworth Prime', 'Emperor of the Forge', 'mech_3', 1.45, '#c0f0ff', '#4ff0ff', { type: 'campaign', ch: 9 }),
  H('vyrmax', 'k', 'Vyrmax the Eternal', 'King of Dragons', 'dragon_evolved', 1.4, '#ffd0a0', '#ff8a1a', { type: 'campaign', ch: 10 }),
  H('oberon', 'k', 'Oberon Greenmantle', 'King of the Elder Wood', 'hooded_adventurer', 1.45, '#c8ffc0', '#6aff5a', { type: 'level', n: 15 }),
  H('zarion', 'k', 'Zarion Stormcaller', 'Archmage of the Tower', 'animated_wizard', 1.45, '#d8c8ff', '#9b7bff', { type: 'level', n: 25 }),
  H('blackbeard', 'k', 'Captain Redmane', 'Terror of the Seven Seas', 'pirate_captain', 1.45, '#ffd8b0', '#ffcc3a', { type: 'gold', cost: 5000 }),
  H('ymir', 'k', 'Ymir Frostfather', 'King of Winter', 'yeti_3', 1.45, '#e8faff', '#aef0ff', { type: 'achievement', id: 'wins50' }),
  H('mycelor', 'k', 'Mycelor', 'The Fungal Crown', 'mushroom_king', 1.4, '#ffd0ff', '#d27aff', { type: 'achievement', id: 'puzzles10' }),
  H('zorg', 'k', 'Overlord Zorg', 'Grand Commander of the Fleet', 'alien_3', 1.45, '#d0ffc0', '#7cff4a', { type: 'rating', n: 1400 }),
  H('ragnar', 'k', 'Ragnar Bloodaxe', 'Jarl of the Fjords', 'kk_barbarian', 1.5, '#ffd8c0', '#ff6a3a', { type: 'rating', n: 1550 }),
  H('solarius', 'k', 'Solarius the Radiant', 'The Sun King', 'king_2', 1.5, '#fff6c8', '#fff08a', { type: 'rating', n: 1700 }),
  H('mordrek', 'k', 'Mordrek the Black', 'The Champion Eternal', 'kk_skeleton_warrior', 1.55, '#a0a0b0', '#ff2a4a', { type: 'rating', n: 1900 }),
  H('barnabus', 'k', 'Sir Barnabus', 'Lord of the Farmyard', 'bull', 1.15, '#fff0d0', '#ffd24a', { type: 'achievement', id: 'games50' }),
  H('fenris', 'k', 'Fenris the Grey', 'Alpha of All Wolves', 'wolf_2', 1.1, '#e0e8ff', '#8fb8ff', { type: 'chest' }),
  H('golem', 'k', 'Old Granite', 'The Living Mountain', 'giant', 1.5, '#e8e0d0', '#c8a060', { type: 'chest' }),
  H('kingrat', 'k', 'King Gnawbone', 'Monarch of the Sewers', 'rat', 1.0, '#ffe0c0', '#a6e22e', { type: 'streak', n: 14 }),
  H('season_k1', 'k', 'Valdris the Conqueror', 'Season Champion', 'kk_knight', 1.5, '#ffd0d0', '#ff4a6a', { type: 'season', tier: 30, slot: 0 }),
  H('season_k2', 'k', 'Hakon Wintermaw', 'Season Champion', 'yeti_2', 1.45, '#d8f4ff', '#6ad0ff', { type: 'season', tier: 30, slot: 1 }),
  H('season_k3', 'k', 'Ashkar the Ember Lord', 'Season Champion', 'blue_demon', 1.5, '#ffc8a0', '#ff7a1a', { type: 'season', tier: 30, slot: 2 }),
  // ---- queens
  H('elowen', 'q', 'Elowen Dawnstar', 'Queen of the High Elves', 'animated_woman', 1.4, '#fff6d8', '#ffe8a0', { type: 'level', n: 3 }),
  H('morgana', 'q', 'Morgana Nightshade', 'The Witch Queen', 'witch', 1.45, '#e0c8ff', '#b05aff', { type: 'level', n: 8 }),
  H('sylvara', 'q', 'Sylvara Moonwhisper', 'Queen of the Night Elves', 'kk_rogue_hooded', 1.45, '#c8d8ff', '#8fb8ff', { type: 'level', n: 12 }),
  H('brunhild', 'q', 'Brunhild Shieldbreaker', 'Valkyrie of the North', 'animated_woman_3', 1.45, '#fff0d8', '#ffd24a', { type: 'level', n: 20 }),
  H('isolde', 'q', 'Isolde the Fair', 'Queen of the Realm', 'animated_woman_2', 1.4, '#ffe8f0', '#ff9ad0', { type: 'level', n: 30 }),
  H('nyx', 'q', 'Nyx', 'Queen of Shadows', 'kk_rogue', 1.45, '#b8a8d8', '#6a4aff', { type: 'level', n: 40 }),
  H('gorza', 'q', 'Gorza the Mighty', 'Warmother of the Orcs', 'orc_enemy', 1.45, '#ffd0c0', '#ff6a3a', { type: 'campaign', ch: 2 }),
  H('sekhmara', 'q', 'Sekhmara', 'The Bone Empress', 'kk_skeleton_rogue', 1.45, '#e8ffe8', '#7dff9a', { type: 'campaign', ch: 6 }),
  H('lilith', 'q', 'Lilith Ashenwing', 'Queen of the Abyss', 'demon_2', 1.5, '#ffc8c8', '#ff3a5a', { type: 'campaign', ch: 7 }),
  H('ignia', 'q', 'Ignia Flamecrest', 'Dragon Queen', 'dragon_2', 1.35, '#ffe0b0', '#ffae2a', { type: 'achievement', id: 'campaign' }),
  H('anne', 'q', 'Anne Stormsail', 'Pirate Queen', 'anne', 1.45, '#ffe8d0', '#4fc3f7', { type: 'gold', cost: 4500 }),
  H('frosta', 'q', 'Frosta Everwhite', 'The Snow Queen', 'woman_in_dress', 1.45, '#e8fbff', '#aef0ff', { type: 'gold', cost: 6000 }),
  H('mystra', 'q', 'Mystra Starweaver', 'Mistress of the Arcane', 'kk_mage', 1.45, '#e0d0ff', '#9b7bff', { type: 'achievement', id: 'puzzles50' }),
  H('verdana', 'q', 'Verdana Thornheart', 'Queen of Roses', 'animated_woman', 1.45, '#d8ffd0', '#5fbf3a', { type: 'achievement', id: 'collector' }),
  H('hexa', 'q', 'Hexa Prime', 'Queen of the Hive', 'armabee_evolved', 1.25, '#fff0b0', '#e0c030', { type: 'achievement', id: 'captures1000' }),
  H('electra', 'q', 'Electra', 'The Iron Maiden', 'mech_4', 1.45, '#d0f8ff', '#4ff0ff', { type: 'rating', n: 1300 }),
  H('athena', 'q', 'Athena Goldspear', 'Queen of the Arena', 'animated_woman_3', 1.5, '#fff6c8', '#ffd24a', { type: 'rating', n: 1500 }),
  H('selene', 'q', 'Selene of the Moon', 'Champion Queen', 'woman_in_dress', 1.5, '#e8e8ff', '#c8d8ff', { type: 'rating', n: 1800 }),
  H('phantasma', 'q', 'Phantasma', 'Queen of the Restless', 'ghost', 1.3, '#e0f4ff', '#b8e8ff', { type: 'chest' }),
  H('slimeqn', 'q', 'Queen Gloopella', 'Empress of Ooze', 'pink_slime', 1.2, '#ffd0f0', '#ff7ae0', { type: 'chest' }),
  H('cluckra', 'q', 'Cluckra the Bold', 'Queen of the Coop', 'chicken_2', 1.0, '#fff8e0', '#ffd24a', { type: 'achievement', id: 'streak' }),
  H('raptora', 'q', 'Raptora', 'Huntress of the Valley', 'velociraptor', 1.2, '#f0ffd0', '#b0ff4a', { type: 'streak', n: 30 }),
  H('season_q1', 'q', 'Seraphine Brightblade', 'Season Champion', 'animated_woman_2', 1.5, '#fff0e0', '#ffcf6a', { type: 'season', tier: 20, slot: 0 }),
  H('season_q2', 'q', 'Kalista Venomkiss', 'Season Champion', 'kk_rogue_hooded', 1.5, '#e0ffd8', '#6aff5a', { type: 'season', tier: 20, slot: 1 }),
  H('season_q3', 'q', 'Aurora Skydancer', 'Season Champion', 'witch', 1.5, '#e8f0ff', '#8fb8ff', { type: 'season', tier: 20, slot: 2 }),
  // ---- heroes found only at the summon altar
  H('aldric', 'k', 'Aldric the Just', 'Lord of the Silver Keep', 'kk_knight', 1.45, '#e8f0ff', '#c8d8ff', { type: 'summon' }),
  H('borin', 'k', 'Borin Hammerhand', 'Smith-King of Karak', 'kk_barbarian', 1.45, '#ffd8a8', '#ff9a3a', { type: 'summon' }),
  H('cedric', 'k', 'Cedric Oakenshield', 'Warden of the Marches', 'adventurer', 1.45, '#e0ffd0', '#8fe060', { type: 'summon' }),
  H('darius', 'k', 'Darius Sandstorm', 'Sultan of the Dunes', 'adventurer_2', 1.45, '#fff0c0', '#ffcf6a', { type: 'summon' }),
  H('eldrin', 'k', 'Eldrin Starborn', 'King of the Sky Isles', 'birb', 1.2, '#e8f6ff', '#8fd0ff', { type: 'summon' }),
  H('falk', 'k', 'Falk the Hunter', 'Lord of the Wild Hunt', 'stag', 1.2, '#f0e0c8', '#c8a060', { type: 'summon' }),
  H('gorrak', 'k', 'Gorrak Skullsplitter', 'Tyrant of the Wastes', 'orc_enemy', 1.45, '#ffc0b0', '#ff5a3a', { type: 'summon' }),
  H('haldor', 'k', 'Haldor Frostbeard', 'Jarl of the Ice Hold', 'yeti', 1.45, '#e8fbff', '#9fe8ff', { type: 'summon' }),
  H('ingvar', 'k', 'Ingvar the Tall', 'King of the Giants', 'giant', 1.45, '#f0e8d8', '#d8c8a0', { type: 'summon' }),
  H('jorund', 'k', 'Jorund Ironclad', 'The Clockwork Lord', 'robot_enemy_large', 1.45, '#d8f0ff', '#6ad0ff', { type: 'summon' }),
  H('kael', 'k', 'Kael Shadowmantle', 'Prince of Thieves', 'kk_rogue_hooded', 1.45, '#c8c0e0', '#8a6aff', { type: 'summon' }),
  H('lucan', 'k', 'Lucan Wolfsbane', 'King of the Moors', 'wolf', 1.2, '#e0e0f0', '#a0b0ff', { type: 'summon' }),
  H('magnus', 'k', 'Magnus Goldhorn', 'Bull King of the Plains', 'bull', 1.2, '#ffe8c0', '#ffc04a', { type: 'summon' }),
  H('nergal', 'k', 'Nergal', 'Lord of the Grave', 'kk_skeleton_warrior', 1.45, '#d8ffd8', '#5aff8a', { type: 'summon' }),
  H('orrin', 'k', 'Orrin the Wise', 'The Hermit King', 'wizard_2', 1.45, '#e8e0ff', '#b0a0ff', { type: 'summon' }),
  H('pyrros', 'k', 'Pyrros Flameheart', 'King of Cinders', 'demon', 1.45, '#ffd0b0', '#ff6a1a', { type: 'summon' }),
  H('quill', 'k', 'King Quill', 'Lord of the Hedgerows', 'hedgehog', 1.2, '#fff0d8', '#ffd24a', { type: 'summon' }),
  H('rorik', 'k', 'Rorik Seawolf', 'King of the Reavers', 'sharky', 1.45, '#d0f0ff', '#4fc3f7', { type: 'summon' }),
  H('sarkon', 'k', 'Sarkon the Vast', 'The Shambling King', 'zombie_2', 1.45, '#e0f0c8', '#8ab04a', { type: 'summon' }),
  H('tharok', 'k', 'Tharok Stonehide', 'The Horned Titan', 'triceratops', 1.2, '#f0f0c8', '#c8e060', { type: 'summon' }),
  H('ulric', 'k', 'Ulric Duskblade', 'The Twilight Knight', 'ninja_2', 1.45, '#d8c8ff', '#7a5aff', { type: 'summon' }),
  H('vorn', 'k', 'Vorn the Hollow', 'The Faceless King', 'ghost_skull', 1.45, '#e8f4ff', '#b8e8ff', { type: 'summon' }),
  H('wulf', 'k', 'Wulfgar the Bold', 'King of the North Road', 'kk_knight', 1.45, '#ffe0c8', '#ff9a5a', { type: 'summon' }),
  H('xerxes', 'k', 'Xerxes Venomfang', 'King of Serpents', 'snake', 1.2, '#e0ffd0', '#6aff5a', { type: 'summon' }),
  H('yorick', 'k', 'Yorick Grimgrin', 'The Jester King', 'henry', 1.45, '#ffe0f0', '#ff7ae0', { type: 'summon' }),
  H('ariadne', 'q', 'Ariadne Silverthread', 'Queen of the Labyrinth', 'animated_woman', 1.45, '#f0f0ff', '#c8d8ff', { type: 'summon' }),
  H('beatrix', 'q', 'Beatrix Ironrose', 'Queen of the Iron Keep', 'animated_woman_3', 1.45, '#ffe0e0', '#ff6a8a', { type: 'summon' }),
  H('celestine', 'q', 'Celestine Dawnbringer', 'Queen of the Morning', 'woman_in_dress', 1.45, '#fff8e0', '#ffe88a', { type: 'summon' }),
  H('drusilla', 'q', 'Drusilla Bloodmoon', 'Vampire Queen', 'witch', 1.45, '#ffd0d0', '#ff2a4a', { type: 'summon' }),
  H('eira', 'q', 'Eira Snowfall', 'Queen of the Glaciers', 'kk_mage', 1.45, '#e8fbff', '#aef0ff', { type: 'summon' }),
  H('freya', 'q', 'Freya Goldtress', 'Queen of the Harvest', 'animated_woman_2', 1.45, '#fff0c8', '#ffcf4a', { type: 'summon' }),
  H('gwendolyn', 'q', 'Gwendolyn Swiftarrow', 'Ranger Queen', 'kk_rogue', 1.45, '#e0ffd8', '#6ad06a', { type: 'summon' }),
  H('hespera', 'q', 'Hespera Nightbloom', 'Queen of the Evening', 'anne', 1.45, '#e0d0ff', '#b07aff', { type: 'summon' }),
  H('ivy', 'q', 'Ivy Thornwick', 'Queen of the Brambles', 'animated_woman', 1.45, '#d8ffd0', '#4fbf3a', { type: 'summon' }),
  H('juno', 'q', 'Juno Skyhelm', 'Queen of the Storm Peaks', 'birb', 1.2, '#e8f4ff', '#8fc8ff', { type: 'summon' }),
  H('kira', 'q', 'Kira Blackfeather', 'Raven Queen', 'bat', 1.2, '#d0c8e0', '#7a5aaf', { type: 'summon' }),
  H('luna', 'q', 'Luna Silvermane', 'Queen of Wolves', 'wolf_2', 1.2, '#e8e8ff', '#c8d8ff', { type: 'summon' }),
  H('maeve', 'q', 'Maeve the Wild', 'Queen of the Fae', 'kk_rogue_hooded', 1.45, '#f0ffe0', '#9aff6a', { type: 'summon' }),
  H('nerissa', 'q', 'Nerissa Tidecaller', 'Queen of the Deep', 'shark_2', 1.2, '#d0f4ff', '#4fd0ff', { type: 'summon' }),
  H('ophelia', 'q', 'Ophelia Graves', 'Queen of Mourning', 'ghost', 1.45, '#e8f0ff', '#b8d8ff', { type: 'summon' }),
  H('persephone', 'q', 'Persephone', 'Queen of the Underworld', 'kk_skeleton_mage', 1.45, '#ffe0ff', '#d27aff', { type: 'summon' }),
  H('quinn', 'q', 'Quinn Lightfoot', 'Queen of the Thieves Guild', 'ninja', 1.45, '#e0d8ff', '#9a7aff', { type: 'summon' }),
  H('rowena', 'q', 'Rowena Emberglow', 'Fire Queen', 'demon_2', 1.45, '#ffe0c0', '#ff8a2a', { type: 'summon' }),
  H('saffron', 'q', 'Saffron Sunveil', 'Queen of the Oasis', 'animated_woman_3', 1.45, '#fff4d0', '#ffd86a', { type: 'summon' }),
  H('tamsin', 'q', 'Tamsin Mossheart', 'Queen of the Mushroom Court', 'mushnub_evolved', 1.2, '#ffe0f8', '#e07aff', { type: 'summon' }),
  H('ursula', 'q', 'Ursula Deepmaw', 'Sea Witch', 'squidle', 1.2, '#e0d8ff', '#8a6aff', { type: 'summon' }),
  H('vesper', 'q', 'Vesper Duskwing', 'Queen of Moths', 'enemy_flying', 1.2, '#f0e8ff', '#c8b0ff', { type: 'summon' }),
  H('winter', 'q', 'Winter', 'The Silent Queen', 'yeti_2', 1.45, '#f0fbff', '#c8f0ff', { type: 'summon' }),
  H('xyla', 'q', 'Xyla Neonheart', 'Queen of the Machines', 'mech_2', 1.45, '#d8fbff', '#4ff0ff', { type: 'summon' }),
  H('zara', 'q', 'Zara Goldwing', 'Phoenix Queen', 'dragon', 1.2, '#fff0c0', '#ffae2a', { type: 'summon' }),
];
HEROES.find((h) => h.id === 'thorin').wide = 1.35;

// Rarity: how hard a hero is to get.
function rarityOf(h) {
  const u = h.unlock;
  if (u.type === 'season' || u.type === 'chest' || (u.type === 'campaign' && u.ch >= 7) || (u.type === 'rating' && u.n >= 1700) || (u.type === 'gold' && u.cost >= 6000) || (u.type === 'level' && u.n >= 30) || (u.type === 'achievement' && ['campaign', 'captures1000', 'puzzles50'].includes(u.id)) || u.type === 'streak' && u.n >= 30) return 'Legendary';
  if (u.type === 'summon') return null;
  if ((u.type === 'level' && u.n <= 8) || (u.type === 'campaign' && u.ch <= 3) || (u.type === 'achievement' && ['games50', 'streak'].includes(u.id))) return 'Rare';
  return 'Epic';
}
// Summon-only heroes: spread across the rarities.
HEROES.forEach((h, i) => { h.rarity = rarityOf(h) || (i % 5 === 0 ? 'Legendary' : i % 5 < 3 ? 'Rare' : 'Epic'); });
export const RARITY_COLORS = { Rare: '#42a5f5', Epic: '#ab47bc', Legendary: '#ffb300' };

// Passive skills (reward bonuses), stronger with rarity and each awakening star.
const PASSIVES = [
  { id: 'gold', name: 'Royal Treasury', text: (v) => '+' + v + '% gold from battles' },
  { id: 'season', name: 'War Banners', text: (v) => '+' + v + '% season XP' },
  { id: 'xp', name: 'Veteran’s Wisdom', text: (v) => '+' + v + '% experience' },
  { id: 'shards', name: 'Shard Seeker', text: (v) => v + '% chance of a bonus shard after each battle' },
];
const BASE = { Rare: 5, Epic: 10, Legendary: 15 };
HEROES.forEach((h, i) => { h.passive = PASSIVES[i % PASSIVES.length].id; });
export function passiveValue(h, stars) { return Math.round(BASE[h.rarity] * (1 + 0.2 * (stars || 0)) * (h.passive === 'shards' ? 2 : 1)); }
export function passiveText(h, stars) { const P = PASSIVES.find((x) => x.id === h.passive); return P.name + ': ' + P.text(passiveValue(h, stars)); }
// Active power in Clash of Realms (replaces the army's power while the hero leads).
const POWER_TYPES = ['smite', 'raise', 'swap', 'blink', 'empower'];
const POWER_NAMES = { smite: ['Royal Decree', 'Wrath', 'Judgement', 'Doom'], raise: ['Rally', 'Call to Arms', 'Second Wind', 'Reinforcements'], swap: ['Gambit', 'Sleight', 'Royal Exchange', 'Trickery'], blink: ['Royal Passage', 'Step Between', 'Wind Walk', 'Mirage'], empower: ['Knighthood', 'Ascension', 'Anointing', 'Champion’s Call'] };
HEROES.forEach((h, i) => { const t = POWER_TYPES[(i * 7) % 5]; h.power = { type: t, name: POWER_NAMES[t][i % 4] }; });
export const MAX_STARS = 5;
export const heroById = (id) => HEROES.find((h) => h.id === id);

// Human-readable requirement.
export function heroRequirement(h) {
  const u = h.unlock;
  return { level: 'Reach level ' + u.n, campaign: 'Win campaign chapter ' + u.ch, gold: '🪙 ' + (u.cost || 0).toLocaleString(), achievement: 'Achievement: ' + u.id,
    rating: 'Online rating ' + u.n, chest: 'Rare find in war chests', summon: 'Summon altar only', streak: u.n + '-day login streak', season: 'Season pass tier ' + u.tier }[u.type] || '';
}
