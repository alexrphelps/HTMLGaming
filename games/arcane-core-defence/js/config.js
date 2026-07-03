(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;

  acd.CONFIG = {
    version: '1.0.0',
    arena: {
      width: 1600,
      height: 1000,
      coreRadius: 34,
      edgePadding: 80
    },
    caps: {
      enemies: 180,
      projectiles: 260,
      xpOrbs: 160,
      particles: 360,
      beams: 28,
      effects: 120
    },
    tower: {
      maxHp: 100,
      maxShield: 34,
      shieldRegenDelay: 4,
      shieldRegen: 4,
      damage: 12,
      fireRate: 1.15,
      projectileSpeed: 560,
      range: 430,
      critChance: 0.05,
      critMultiplier: 1.65
    },
    leveling: {
      base: 18,
      scale: 12,
      power: 1.18
    },
    spawn: {
      firstDelay: 1.1,
      baseInterval: 1.65,
      minimumInterval: 0.22,
      pressureRamp: 0.016,
      bossInterval: 58
    },
    mutation: {
      firstAt: 28,
      interval: 34
    },
    xp: {
      collectRadius: 26,
      magnetRadius: 240,
      magnetSpeed: 230
    },
    dtMax: 0.05
  };

  acd.ENEMY_TYPES = {
    basic: {
      name: 'Shard',
      hp: 22,
      speed: 54,
      damage: 8,
      radius: 15,
      xp: 5,
      color: '#ff4e88',
      sides: 4,
      weight: 1
    },
    fast: {
      name: 'Needle',
      hp: 13,
      speed: 98,
      damage: 6,
      radius: 12,
      xp: 5,
      color: '#62f5ff',
      sides: 3,
      weight: 0.32
    },
    tank: {
      name: 'Bulwark',
      hp: 86,
      speed: 34,
      damage: 16,
      radius: 24,
      xp: 14,
      color: '#c88bff',
      sides: 6,
      weight: 0.18
    },
    swarm: {
      name: 'Spark',
      hp: 8,
      speed: 78,
      damage: 4,
      radius: 8,
      xp: 2,
      color: '#f8ff7a',
      sides: 5,
      weight: 0.26
    },
    splitter: {
      name: 'Fracture',
      hp: 36,
      speed: 46,
      damage: 10,
      radius: 18,
      xp: 8,
      color: '#ff9d5a',
      sides: 5,
      weight: 0.14,
      splits: 3
    },
    boss: {
      name: 'Corrupted Sigil',
      hp: 640,
      speed: 25,
      damage: 32,
      radius: 48,
      xp: 90,
      color: '#ff314f',
      sides: 9,
      weight: 0
    }
  };

  acd.UPGRADES = [
    { id: 'runeBarrel', name: 'Rune-Fed Barrel', rarity: 'common', tags: ['plasma', 'gatling'], summary: '+22% fire rate.', max: 8 },
    { id: 'starforgedLens', name: 'Starforged Lens', rarity: 'common', tags: ['plasma', 'sniper'], summary: '+18% damage and range.', max: 7 },
    { id: 'magnetChoir', name: 'Magnet Choir', rarity: 'common', tags: ['engine'], summary: 'XP orbs fly farther and grant +12% XP.', max: 5 },
    { id: 'aegisReformation', name: 'Aegis Reformation', rarity: 'common', tags: ['fortress'], summary: 'Increase shield capacity and recovery.', max: 6 },
    { id: 'twinGlyphs', name: 'Twin Glyphs', rarity: 'rare', tags: ['plasma', 'gatling'], summary: 'Fire an additional bolt.', max: 3 },
    { id: 'astralPiercing', name: 'Astral Piercing', rarity: 'rare', tags: ['sniper'], summary: 'Bolts pierce one more enemy.', max: 4 },
    { id: 'thunderSigil', name: 'Thunder Sigil', rarity: 'rare', tags: ['storm'], summary: 'Critical hits and some shots chain lightning.', max: 6 },
    { id: 'gravityHex', name: 'Gravity Hex', rarity: 'rare', tags: ['blender', 'fortress'], summary: 'Enemies near the core are slowed.', max: 5 },
    { id: 'familiarCircuit', name: 'Familiar Circuit', rarity: 'rare', tags: ['drone'], summary: 'Add an orbiting arcane drone.', max: 5 },
    { id: 'starfirePayload', name: 'Starfire Payload', rarity: 'epic', tags: ['starfire'], summary: 'Bolts explode on impact.', max: 5 },
    { id: 'astralFragmentation', name: 'Astral Fragmentation', rarity: 'epic', tags: ['gatling', 'starfire'], summary: 'Some shots split into shard volleys.', max: 4 },
    { id: 'closeRangeSun', name: 'Close-Range Sun', rarity: 'epic', tags: ['blender'], summary: 'An aura burns nearby enemies every second.', max: 5 },
    { id: 'seraphicCapacitors', name: 'Seraphic Capacitors', rarity: 'epic', tags: ['fortress', 'engine'], summary: 'Gain health, shield, and regeneration.', max: 4 },
    { id: 'judgementBeam', name: 'Judgement Beam', rarity: 'legendary', tags: ['beam', 'sniper'], summary: 'Every tenth shot becomes a beam lance.', max: 3 },
    { id: 'stormCrown', name: 'Storm Crown', rarity: 'legendary', tags: ['storm', 'drone'], summary: 'Drones and lightning trigger more often.', max: 3 },
    { id: 'voidDividend', name: 'Void Dividend', rarity: 'legendary', tags: ['engine'], summary: 'Kills feed XP and damage scaling.', max: 3 }
  ];

  acd.MUTATIONS = [
    { id: 'quickenedHorde', name: 'Quickened Horde', summary: 'Enemies move faster.', counters: ['sniper', 'beam'], weight: 1 },
    { id: 'crystalCarapace', name: 'Crystal Carapace', summary: 'Enemies gain health.', counters: ['gatling', 'storm'], weight: 1 },
    { id: 'voidShields', name: 'Void Shields', summary: 'Some enemies arrive shielded.', counters: ['storm', 'starfire'], weight: 0.9 },
    { id: 'fractureSpores', name: 'Fracture Spores', summary: 'Some enemies split on death.', counters: ['starfire', 'blender'], weight: 0.8 },
    { id: 'regrowthSignal', name: 'Regrowth Signal', summary: 'Damaged enemies regenerate.', counters: ['sniper', 'beam'], weight: 0.7 },
    { id: 'volatileShells', name: 'Volatile Shells', summary: 'Enemies burst near the tower.', counters: ['fortress'], weight: 0.8 },
    { id: 'swarmMandate', name: 'Swarm Mandate', summary: 'Groups spawn more often.', counters: ['blender', 'drone'], weight: 0.9 },
    { id: 'escortProtocol', name: 'Escort Protocol', summary: 'Bosses arrive with escorts.', counters: ['drone', 'starfire'], weight: 0.65 }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
