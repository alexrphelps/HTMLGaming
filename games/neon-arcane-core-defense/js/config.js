(function installNeonArcaneCoreDefenseConfig(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  acd.PALETTE = {
    enemy: {
      red: '#ff335c',
      orange: '#ff8a3d',
      amber: '#ffd166',
      yellow: '#fff176',
      white: '#ffffff'
    },
    player: {
      green: '#5dff9f',
      blue: '#68f5ff',
      purple: '#b36cff',
      violet: '#d9a6ff',
      teal: '#9bf6ff'
    }
  };

  acd.OPENING = {
    invulnerableSeconds: 45,
    protectedSeconds: 60,
    firstMutationAt: 76,
    firstBossAt: 96,
    safeHpFloor: 1,
    spawnCap: 1,
    safetyPulseCooldown: 5.5,
    safetyPulseRadius: 285,
    safetyPulseDamage: 72,
    forbiddenEnemies: ['tank', 'splitter', 'warden', 'phaser', 'leecher', 'sparkcaster', 'sunSpitter', 'prismAcolyte', 'artillery', 'nullMoth', 'harbinger', 'glider', 'shieldbearer', 'healer', 'blink', 'hexproof', 'carrier'],
    forbiddenMutations: ['armor', 'splitters', 'shields', 'exploders', 'regen', 'jammedLeylines', 'droneStatic', 'brittleRunes', 'arcaneFog', 'coordinatedPack', 'shieldChoir', 'blinkFever', 'bossHerald', 'rotatingPressure', 'unstableXp', 'adaptive', 'portalBloom', 'hexproofStrain', 'eliteGeometry', 'leeching', 'fractureBloom']
  };

  acd.DEATH_LINES = [
    'The tower experienced rapid unscheduled arcane disassembly.',
    'The core tried diplomacy. The horde misunderstood it as a snack invitation.',
    'A tiny committee of hostile algorithms has voted your tower out of existence.',
    'The containment rune held bravely until it very much did not.',
    'Your defense grid has become a decorative crater with excellent neon ambience.',
    'The void sends condolences and an invoice for the broken magic.'
  ];

  acd.RARITIES = [
    { key: 'common', label: 'Common', weight: 62, mult: 1.0 },
    { key: 'rare', label: 'Rare', weight: 25, mult: 1.35 },
    { key: 'epic', label: 'Epic', weight: 10, mult: 1.85 },
    { key: 'legendary', label: 'Legendary', weight: 3, mult: 2.7 }
  ];

  acd.MUTATIONS = [
    { id: 'haste', name: 'Haste Sigils', desc: 'Enemies move faster.', minTime: 0 },
    { id: 'armor', name: 'Chrome Carapace', desc: 'Enemies gain extra health.', minTime: 95 },
    { id: 'swarm', name: 'Swarm Census', desc: 'More enemies spawn per wave.', minTime: 0 },
    { id: 'splitters', name: 'Fractal Bodies', desc: 'More splitters appear.', minTime: 70 },
    { id: 'shields', name: 'Void Shields', desc: 'Enemies spawn with shields.', minTime: 95 },
    { id: 'exploders', name: 'Nova Blood', desc: 'Some enemies burst on death.', minTime: 95 },
    { id: 'regen', name: 'Witchcode Regen', desc: 'Enemies slowly regenerate.', minTime: 95 },
    { id: 'jammedLeylines', name: 'Jammed Leylines', desc: 'Rail and beam weapons occasionally stutter.', minTime: 80 },
    { id: 'droneStatic', name: 'Drone Static', desc: 'Drone fire control slows down.', minTime: 95 },
    { id: 'brittleRunes', name: 'Brittle Runes', desc: 'Core hits bite harder after shields fall.', minTime: 110 },
    { id: 'arcaneFog', name: 'Arcane Fog', desc: 'Targeting range is compressed.', minTime: 85 },
    { id: 'coordinatedPack', name: 'Coordinated Pack', desc: 'Enemies accelerate near one another.', minTime: 70 },
    { id: 'shieldChoir', name: 'Shield Choir', desc: 'Support enemies are more likely to appear.', minTime: 95 },
    { id: 'blinkFever', name: 'Blink Fever', desc: 'Phasing enemies enter the wave mix.', minTime: 80 },
    { id: 'bossHerald', name: 'Boss Herald', desc: 'The next boss arrives sooner.', minTime: 120 },
    { id: 'rotatingPressure', name: 'Rotating Pressure Rings', desc: 'The danger rings pulse and rotate.', minTime: 90 },
    { id: 'unstableXp', name: 'Unstable XP', desc: 'XP drops are larger but decay faster.', minTime: 100 },
    { id: 'adaptive', name: 'Adaptive Plating', desc: 'Enemies slightly resist your most-used damage type.', minTime: 105 },
    { id: 'portalBloom', name: 'Portal Bloom', desc: 'Enemies arrive from clustered edge portals.', minTime: 105 },
    { id: 'hexproofStrain', name: 'Hexproof Strain', desc: 'Hexproof enemies enter the wave mix.', minTime: 115 },
    { id: 'eliteGeometry', name: 'Elite Geometry', desc: 'Elite variants begin appearing.', minTime: 115 },
    { id: 'leeching', name: 'Leeching Shells', desc: 'Enemies heal slightly when damaging shields.', minTime: 110 },
    { id: 'fractureBloom', name: 'Fracture Bloom', desc: 'Carriers and splitters become more common.', minTime: 105 }
  ];

  acd.ENEMY_TYPES = {
    basic: { radius: 12, speed: 36, hp: 10, damage: 2.6, xp: 5.5, shards: 1, shardChance: 0.16, color: acd.PALETTE.enemy.orange, shape: 3 },
    fast: { radius: 9, speed: 72, hp: 7, damage: 2.8, xp: 5.5, shards: 1, shardChance: 0.18, color: acd.PALETTE.enemy.yellow, shape: 4 },
    tank: { radius: 19, speed: 22, hp: 54, damage: 7, xp: 9, shards: 2, shardChance: 0.34, color: acd.PALETTE.enemy.red, shape: 6 },
    swarm: { radius: 7, speed: 61, hp: 4, damage: 1.8, xp: 3, shards: 1, shardChance: 0.09, color: acd.PALETTE.enemy.amber, shape: 5 },
    splitter: { radius: 14, speed: 38, hp: 20, damage: 5, xp: 8, shards: 2, shardChance: 0.28, color: acd.PALETTE.enemy.orange, shape: 5 },
    glider: { radius: 13, speed: 44, hp: 18, damage: 3.8, xp: 7, shards: 2, shardChance: 0.24, color: acd.PALETTE.enemy.yellow, shape: 4, orbit: true },
    shieldbearer: { radius: 17, speed: 28, hp: 42, damage: 5.5, xp: 11, shards: 3, shardChance: 0.42, color: acd.PALETTE.enemy.white, shape: 6, support: true },
    healer: { radius: 15, speed: 31, hp: 34, damage: 4.5, xp: 10, shards: 3, shardChance: 0.42, color: acd.PALETTE.enemy.amber, shape: 5, healer: true },
    blink: { radius: 11, speed: 45, hp: 21, damage: 6, xp: 9, shards: 2, shardChance: 0.34, color: acd.PALETTE.enemy.red, shape: 3, blink: true },
    hexproof: { radius: 15, speed: 35, hp: 32, damage: 5, xp: 10, shards: 3, shardChance: 0.42, color: acd.PALETTE.enemy.white, shape: 7, slowImmune: true, auraResist: 0.55 },
    carrier: { radius: 16, speed: 33, hp: 38, damage: 5.5, xp: 12, shards: 3, shardChance: 0.46, color: acd.PALETTE.enemy.orange, shape: 5, carrier: true },
    warden: { radius: 16, speed: 28, hp: 42, damage: 4.5, xp: 11, shards: 3, shardChance: 0.44, color: acd.PALETTE.enemy.yellow, shape: 6, support: true },
    phaser: { radius: 11, speed: 49, hp: 24, damage: 4.2, xp: 8, shards: 2, shardChance: 0.3, color: acd.PALETTE.enemy.orange, shape: 4 },
    leecher: { radius: 13, speed: 42, hp: 31, damage: 5.5, xp: 9, shards: 2, shardChance: 0.34, color: acd.PALETTE.enemy.red, shape: 5 },
    sparkcaster: { radius: 12, speed: 34, hp: 24, damage: 4.2, xp: 9, shards: 3, shardChance: 0.38, color: acd.PALETTE.enemy.yellow, shape: 5, ranged: true, shotRange: 285, shotSpeed: 165, shotCooldown: 2.45, shotRadius: 4, shotLife: 3.6, shotDamageMult: 0.85 },
    sunSpitter: { radius: 14, speed: 29, hp: 36, damage: 5.4, xp: 11, shards: 4, shardChance: 0.46, color: acd.PALETTE.enemy.amber, shape: 6, ranged: true, shotRange: 305, shotSpeed: 138, shotCooldown: 3.05, shotRadius: 4.5, shotLife: 4, shotDamageMult: 0.7, shotCount: 3, shotSpread: 0.28 },
    prismAcolyte: { radius: 16, speed: 24, hp: 48, damage: 7.2, xp: 13, shards: 5, shardChance: 0.56, color: acd.PALETTE.enemy.white, shape: 7, ranged: true, shotRange: 350, shotSpeed: 118, shotCooldown: 3.7, shotRadius: 6, shotLife: 4.8, shotDamageMult: 1.15 },
    artillery: { radius: 18, speed: 19, hp: 55, damage: 6.5, xp: 12, shards: 4, shardChance: 0.52, color: acd.PALETTE.enemy.orange, shape: 4, ranged: true, shotRange: 330, shotSpeed: 145, shotCooldown: 3.2, shotRadius: 5, shotLife: 4.2, shotDamageMult: 1.1 },
    nullMoth: { radius: 15, speed: 35, hp: 38, damage: 4.8, xp: 12, shards: 4, shardChance: 0.5, color: acd.PALETTE.enemy.white, shape: 7, support: true },
    boss: { radius: 34, speed: 18, hp: 310, damage: 16, xp: 62, shards: 12, shardChance: 1, color: acd.PALETTE.enemy.white, shape: 8, boss: true },
    harbinger: { radius: 39, speed: 17, hp: 380, damage: 18, xp: 82, shards: 18, shardChance: 1, color: acd.PALETTE.enemy.amber, shape: 9, boss: true }
  };

  acd.WEAPON_FAMILIES = {
    railgun: { id: 'railgun', name: 'Railgun', startsOwned: false },
    laser: { id: 'laser', name: 'Laser', startsOwned: false },
    drones: { id: 'drones', name: 'Drones', startsOwned: false },
    mines: { id: 'mines', name: 'Mines', startsOwned: false },
    aura: { id: 'aura', name: 'Flame/Frost Aura', startsOwned: false },
    sniper: { id: 'sniper', name: 'Sniper', startsOwned: false },
    storm: { id: 'storm', name: 'Storm Conduit', startsOwned: false },
    burstOdin: { id: 'burstOdin', name: 'Burst Odin', startsOwned: false },
    nebulaCloud: { id: 'nebulaCloud', name: 'Nebula Cloud', startsOwned: false },
    nPulse: { id: 'nPulse', name: 'N-Pulse', startsOwned: false },
    chakram: { id: 'chakram', name: 'Void Chakram', startsOwned: false },
    blades: { id: 'blades', name: 'Blades of Death', startsOwned: false },
    mortar: { id: 'mortar', name: 'Prism Mortar', startsOwned: false },
    aegis: { id: 'aegis', name: 'Aegis Lance', startsOwned: false }
  };

  acd.STARTER_WEAPONS = [
    {
      id: 'railgun',
      family: 'railgun',
      name: 'Railgun',
      role: 'Precision star bolts',
      desc: 'Fast direct shots with clean scaling into pierce, precision impact, and overcharged rail bursts.',
      apply(state) {
        acd.unlockFamily(state, 'railgun', 0);
      }
    },
    {
      id: 'chakram',
      family: 'chakram',
      name: 'Void Chakram',
      role: 'Ricocheting heavy disc',
      desc: 'A slower moon-blade that rebounds through packs and starts with immediate disc pressure.',
      apply(state) {
        acd.unlockFamily(state, 'chakram', 0);
        state.tower.chakram = Math.max(state.tower.chakram, 1);
        state.tower.chakramTimer = 0;
      }
    },
    {
      id: 'laser',
      family: 'laser',
      name: 'Laser',
      role: 'Continuous beam focus',
      desc: 'A steady leyline beam that burns the closest target and rewards range and split-beam upgrades.',
      apply(state) {
        acd.unlockFamily(state, 'laser', 0);
        state.tower.laser = Math.max(state.tower.laser, 4);
      }
    },
    {
      id: 'drones',
      family: 'drones',
      name: '2 Drones',
      role: 'Orbital familiar swarm',
      desc: 'Two orbiting familiars cover angles around the core and scale into defensive support.',
      apply(state) {
        acd.unlockFamily(state, 'drones', 0);
        state.tower.droneCount = Math.max(state.tower.droneCount, 2);
        acd.syncDrones(state);
      }
    }
  ];

  acd.TURRET_MODES = {
    overchargedRail: { family: 'railgun', name: 'Overcharged Rail' },
    latticeLaser: { family: 'laser', name: 'Lattice Laser' },
    medicDrones: { family: 'drones', name: 'Medic Familiar Command' },
    clusterMines: { family: 'mines', name: 'Cluster Mine Lattice' },
    cryoAura: { family: 'aura', name: 'Cryo Fortress Ring' },
    oracleSniper: { family: 'sniper', name: 'Oracle Star Barrel' },
    stormCapacitor: { family: 'storm', name: 'Storm Capacitor' },
    odinOverdrive: { family: 'burstOdin', name: 'Odin Overdrive Core' },
    nebulaBloom: { family: 'nebulaCloud', name: 'Nebula Bloom Core' },
    pulseArray: { family: 'nPulse', name: 'N-Pulse Array Core' },
    crescentChakram: { family: 'chakram', name: 'Crescent Return Engine' },
    razorHalo: { family: 'blades', name: 'Razor Halo Engine' },
    nebulaMortar: { family: 'mortar', name: 'Nebula Mortar Core' },
    mirrorAegis: { family: 'aegis', name: 'Mirror Aegis Turret' }
  };

  function upgrade(id, family, kind, name, desc, flavour, apply, requires, options) {
    const settings = options || {};
    return {
      id,
      family,
      kind,
      role: settings.role || (kind === 'unlock' ? 'weapon' : kind === 'evolution' ? 'capstone' : (family === 'survival' ? 'defense' : family === 'economy' ? 'economy' : 'power')),
      name,
      desc,
      flavour,
      max: settings.max || (kind === 'unlock' || kind === 'evolution' ? 1 : 6),
      minLevel: settings.minLevel || 1,
      excludes: settings.excludes || [],
      tags: settings.tags || [],
      statLines: settings.statLines || [],
      draft: settings.draft !== false,
      isUseful: settings.isUseful || (() => true),
      requires: requires || (state => kind === 'unlock' ? !acd.hasFamily(state, family) : family === 'relic' || acd.hasFamily(state, family)),
      apply
    };
  }

  function addTowerStat(state, stat, amount, cap) {
    const next = (state.tower[stat] || 0) + amount;
    state.tower[stat] = Number.isFinite(cap) ? Math.min(cap, next) : next;
    return state.tower[stat];
  }

  function multiplyTowerStat(state, stat, factor, cap) {
    const next = (state.tower[stat] || 0) * factor;
    state.tower[stat] = Number.isFinite(cap) ? Math.min(cap, next) : next;
    return state.tower[stat];
  }

  function increaseTowerStat(stat, amount, cap) {
    return (state, mult) => addTowerStat(state, stat, amount * mult, cap);
  }

  function multiplyTowerStatBy(stat, amount, cap) {
    return (state, mult) => multiplyTowerStat(state, stat, 1 + amount * mult, cap);
  }

  function unlockFamilyWithStat(family, stat, amount) {
    return (state, mult) => {
      acd.unlockFamily(state, family, mult);
      increaseTowerStat(stat, amount)(state, mult);
    };
  }

  function levelFamilyWithStat(family, stat, amount, cap) {
    return (state, mult) => {
      increaseTowerStat(stat, amount, cap)(state, mult);
      acd.levelFamily(state, family, mult);
    };
  }

  function addTurretMode(state, family, modeId) {
    state.tower.turretModes[family] = modeId;
    acd.evolveFamily(state, family, modeId);
  }

  function improveShield(state, maxAmount, currentAmount, regenAmount) {
    state.tower.maxShield = (state.tower.maxShield || 0) + maxAmount;
    state.tower.shield = Math.min(state.tower.maxShield, (state.tower.shield || 0) + currentAmount);
    state.tower.shieldRegen = (state.tower.shieldRegen || 0) + (regenAmount || 0);
  }

  function modeUpgrade(id, family, modeId, name, desc, flavour, apply) {
    return upgrade(id, family, 'evolution', name, desc, flavour, (state, mult) => {
      addTurretMode(state, family, modeId);
      if (apply) apply(state, mult);
    }, state => acd.hasFamily(state, family) && !state.tower.turretModes[family], {
      role: 'turret',
      max: 1,
      minLevel: 3,
      tags: ['turret']
    });
  }

  acd.UPGRADES = [
    upgrade('railgunUnlock', 'railgun', 'unlock', 'Arcane Railgun', 'Unlock the precision railgun weapon system. Base damage 13.', 'A straight answer to a crowded magical problem.', (state, mult) => { acd.unlockFamily(state, 'railgun', mult); }, state => !acd.hasFamily(state, 'railgun')),
    upgrade('railgunDamage', 'railgun', 'scaling', 'Prismatic Warhead', 'Railgun damage and pressure control increased.', 'Raw neon force with a little forbidden wizardry.', levelFamilyWithStat('railgun', 'damage', 5), null, { draft: false }),
    upgrade('railgunCadence', 'railgun', 'scaling', 'Chrono Trigger Gear', 'Railgun fire rate increased.', 'The barrel remembers firing before it actually fires.', (state, mult) => { multiplyTowerStatBy('fireRate', 0.18)(state, mult); acd.levelFamily(state, 'railgun', mult); }, null, { draft: false }),
    upgrade('railgunMultishot', 'railgun', 'scaling', 'Rail Charge Capacitor', 'Railgun base damage rises while keeping its single-shot profile.', 'One clean shot, packed with more forbidden voltage.', (state, mult) => { state.tower.damage += 4.5 * mult; acd.levelFamily(state, 'railgun', mult); }, null, { draft: false }),
    upgrade('railgunPierce', 'railgun', 'scaling', 'Piercing Star Bolts', 'Railgun shots pierce more enemies.', 'The projectile refuses to accept that matter is in its way.', (state, mult) => { state.tower.pierce += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'railgun', mult * 0.55); }),
    upgrade('railgunRicochet', 'railgun', 'scaling', 'Ricochet Rune Rails', 'Railgun shots can rebound into another nearby enemy.', 'The shot learns the ancient art of second thoughts.', (state, mult) => { state.tower.ricochet += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'railgun', mult * 0.45); }, state => acd.hasFamily(state, 'railgun') && state.tower.ricochet < 5, { max: 5 }),
    upgrade('targetingRange', 'railgun', 'scaling', 'Far-Sight Targeting Sigil', 'Global targeting range expands for all weapon systems.', 'The tower sees farther into the dark and dislikes what it finds.', (state, mult) => { state.tower.range += 35 * mult; acd.levelFamily(state, 'railgun', mult * 0.35); }, state => acd.hasFamily(state, 'railgun'), { max: 6 }),
    upgrade('phaseLance', 'railgun', 'evolution', 'Phase Lance', 'Railgun shots partially ignore shields and punch harder.', 'The shot leaves before the armor realizes it has been hit.', (state, mult) => { acd.evolveFamily(state, 'railgun', 'phaseLance'); state.tower.damage += 4 * mult; }, state => acd.familyLevel(state, 'railgun') >= 3 && !acd.hasEvolution(state, 'railgun', 'phaseLance')),
    upgrade('starSplitter', 'railgun', 'evolution', 'Star Splitter', 'Railgun impact releases a secondary burst on the struck target.', 'The barrel draws a constellation inside one impossible shot.', (state, mult) => { acd.evolveFamily(state, 'railgun', 'starSplitter'); state.tower.damage += 5 * mult; state.tower.explosive = Math.max(state.tower.explosive, 0.35); }, state => acd.familyLevel(state, 'railgun') >= 3 && !acd.hasEvolution(state, 'railgun', 'starSplitter')),
    modeUpgrade('overchargedRail', 'railgun', 'overchargedRail', 'Overcharged Rail Core', 'Transforms the railgun into slower, heavier single-shot rail bursts.', 'The rail barrel becomes a storm door with a trigger.', (state, mult) => { state.tower.damage += 9 * mult; state.tower.fireRate *= 0.86; }),

    upgrade('laserUnlock', 'laser', 'unlock', 'Continuous Leyline Laser', 'Unlock a continuous beam that burns the nearest enemy.', 'A straight line between science and witchcraft.', unlockFamilyWithStat('laser', 'laser', 4)),
    upgrade('laserFocus', 'laser', 'scaling', 'Focusing Witchglass', 'Laser damage and tracking intensity increased.', 'The beam stops asking politely.', levelFamilyWithStat('laser', 'laser', 3.6), null, { draft: false }),
    upgrade('laserReach', 'laser', 'scaling', 'Leyline Range Lens', 'Laser reach and tower targeting range expand.', 'The beam finds a longer line through the night.', (state, mult) => { state.tower.range += 26 * mult; state.tower.laser += 0.85 * mult; acd.levelFamily(state, 'laser', mult * 0.4); }, state => acd.hasFamily(state, 'laser'), { max: 5 }),
    upgrade('laserPrism', 'laser', 'evolution', 'Prismatic Split Beam', 'Laser burns a second nearby enemy.', 'A single beam learns to become an argument.', (state, mult) => { acd.evolveFamily(state, 'laser', 'splitBeam'); state.tower.laser += 2 * mult; }, state => acd.familyLevel(state, 'laser') >= 3 && !acd.hasEvolution(state, 'laser', 'splitBeam')),
    modeUpgrade('latticeLaser', 'laser', 'latticeLaser', 'Lattice Laser Core', 'Transforms the beam turret into a multi-node lattice that tags nearby enemies.', 'The line becomes a net and the net has opinions.', (state, mult) => { state.tower.laser += 3.5 * mult; }),

    upgrade('droneUnlock', 'drones', 'unlock', 'Orbital Familiar Drone', 'Unlock an orbiting drone that shoots enemies.', 'A little machine familiar, loyal and deeply over-caffeinated.', (state) => { acd.unlockFamily(state, 'drones', 1); state.tower.droneCount += 1; acd.syncDrones(state); }),
    upgrade('droneSwarm', 'drones', 'scaling', 'Familiar Swarm Protocol', 'Add more drones and improve their uptime.', 'The familiars unionize into a tactical doctrine.', (state, mult) => { state.tower.droneCount += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'drones', mult); acd.syncDrones(state); }, null, { draft: false }),
    upgrade('guardianSwarm', 'drones', 'evolution', 'Guardian Swarm', 'Drones also recharge a trickle of shield.', 'Tiny guardians orbit with worrying dedication.', (state, mult) => { acd.evolveFamily(state, 'drones', 'guardianSwarm'); improveShield(state, 12 * mult, 12 * mult, 0); }, state => acd.familyLevel(state, 'drones') >= 3 && !acd.hasEvolution(state, 'drones', 'guardianSwarm')),
    modeUpgrade('medicDrones', 'drones', 'medicDrones', 'Medic Familiar Command', 'Transforms drone command into a defensive swarm that restores shields while firing.', 'The familiars bring tiny repair kits and terrible confidence.', (state, mult) => { state.tower.droneCount += 1; improveShield(state, 16 * mult, 16 * mult, 0); acd.syncDrones(state); }),

    upgrade('mineUnlock', 'mines', 'unlock', 'Rune Mine Layer', 'Unlock periodic explosive mines around the core.', 'The floor becomes a bad place to make decisions.', (state) => { acd.unlockFamily(state, 'mines', 1); state.tower.mineLayer += 1; }),
    upgrade('mineBloom', 'mines', 'scaling', 'Violet Mine Bloom', 'Mines arm faster and hit harder.', 'The floor has follow-up questions.', (state, mult) => { state.tower.mineLayer += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'mines', mult); }, null, { draft: false }),
    upgrade('mineRadius', 'mines', 'scaling', 'Wide Rune Fuse', 'Mine blast radius expands.', 'The warning circle becomes more persuasive.', (state, mult) => { state.tower.explosiveRadius += 10 * mult; acd.levelFamily(state, 'mines', mult * 0.35); }, state => acd.hasFamily(state, 'mines'), { max: 5 }),
    upgrade('singularityMines', 'mines', 'evolution', 'Singularity Mines', 'Mines pull enemies before detonation.', 'Gravity briefly chooses a side.', (state) => { acd.evolveFamily(state, 'mines', 'singularityMines'); state.tower.mineLayer += 1; }, state => acd.familyLevel(state, 'mines') >= 3 && !acd.hasEvolution(state, 'mines', 'singularityMines')),
    modeUpgrade('clusterMines', 'mines', 'clusterMines', 'Cluster Mine Lattice', 'Transforms the mine turret into denser mine clusters with faster deployment.', 'The floor stops being a place and becomes a warning.', (state, mult) => { state.tower.mineLayer += 1 * mult; }),

    upgrade('auraUnlock', 'aura', 'unlock', 'Solar Flame Ring', 'Unlock a damaging aura around the core.', 'A magic circle with serious personal-space issues.', (state, mult) => { acd.unlockFamily(state, 'aura', mult); state.tower.flameRing += 6 * mult; }),
    upgrade('frostGravity', 'aura', 'scaling', 'Gravity Frost Field', 'Aura damage rises and nearby enemies slow.', 'The air thickens into cold blue syrup.', (state, mult) => { state.tower.flameRing += 3 * mult; state.tower.slowField = Math.min(0.75, state.tower.slowField + 0.11 * mult); acd.levelFamily(state, 'aura', mult); }, null, { draft: false }),
    upgrade('auraReach', 'aura', 'scaling', 'Widened Circle Script', 'Aura control expands global range and slowing reach.', 'The circle remembers it was once a horizon.', (state, mult) => { state.tower.range += 22 * mult; state.tower.slowField = Math.min(0.78, state.tower.slowField + 0.035 * mult); acd.levelFamily(state, 'aura', mult * 0.35); }, state => acd.hasFamily(state, 'aura'), { max: 5 }),
    upgrade('arcaneFortress', 'aura', 'evolution', 'Arcane Fortress', 'Aura expands and converts pressure into shield pulses.', 'The core becomes a castle with excellent lighting.', (state, mult) => { acd.evolveFamily(state, 'aura', 'arcaneFortress'); state.tower.flameRing += 5 * mult; }, state => acd.familyLevel(state, 'aura') >= 3 && !acd.hasEvolution(state, 'aura', 'arcaneFortress')),
    modeUpgrade('cryoAura', 'aura', 'cryoAura', 'Cryo Fortress Ring', 'Transforms the aura turret into a wider slowing field with steady core damage.', 'The battlefield learns to move through blue glass.', (state, mult) => { state.tower.flameRing += 2.5 * mult; state.tower.slowField = Math.min(0.78, state.tower.slowField + 0.16); }),

    upgrade('sniperUnlock', 'sniper', 'unlock', 'Sniper Barrel of the Ninth Star', 'Unlock a periodic devastating long-range shot.', 'Slow, rude, accurate, and extremely bright.', (state, mult) => { acd.unlockFamily(state, 'sniper', mult); state.tower.sniper += 1 * mult; }),
    upgrade('sniperOracle', 'sniper', 'scaling', 'Oracle Critical Matrix', 'Sniper and railgun critical pressure increased.', 'The tower calculates exactly where destiny is softest.', (state, mult) => { state.tower.critChance = Math.min(0.7, state.tower.critChance + 0.055 * mult); state.tower.sniper += 0.45 * mult; acd.levelFamily(state, 'sniper', mult); }, null, { draft: false }),
    upgrade('glassStar', 'sniper', 'evolution', 'Glass Star Cannon', 'Sniper beams splash into nearby enemies.', 'One perfect shot becomes everyone else\'s problem.', (state, mult) => { acd.evolveFamily(state, 'sniper', 'glassStar'); state.tower.sniper += 0.8 * mult; }, state => acd.familyLevel(state, 'sniper') >= 3 && !acd.hasEvolution(state, 'sniper', 'glassStar')),
    modeUpgrade('oracleSniper', 'sniper', 'oracleSniper', 'Oracle Star Barrel', 'Transforms the sniper turret into a boss-hunting critical cannon.', 'The tower points at the future and embarrasses it.', (state, mult) => { state.tower.sniper += 0.7 * mult; state.tower.critChance = Math.min(0.78, state.tower.critChance + 0.09); }),

    upgrade('stormUnlock', 'storm', 'unlock', 'Shock Chain Glyph', 'Unlock a storm conduit orb that chains lightning from impact. Base damage 10.', 'The tower invents a group project for electricity.', (state, mult) => { acd.unlockFamily(state, 'storm', mult); state.tower.chain += Math.max(1, Math.floor(mult)); }),
    upgrade('stormConductor', 'storm', 'scaling', 'Storm Conductor Coils', 'Storm arcs jump farther and hit more targets.', 'The air starts taking attendance.', (state, mult) => { state.tower.chain += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'storm', mult); }, null, { draft: false }),
    upgrade('thunderWeb', 'storm', 'evolution', 'Thunder Web', 'Storm arcs periodically web whole clusters.', 'The battlefield becomes a circuit diagram.', (state) => { acd.evolveFamily(state, 'storm', 'thunderWeb'); state.tower.chain += 1; }, state => acd.familyLevel(state, 'storm') >= 3 && !acd.hasEvolution(state, 'storm', 'thunderWeb')),
    modeUpgrade('stormCapacitor', 'storm', 'stormCapacitor', 'Storm Capacitor Core', 'Transforms the storm turret into faster, farther chain lightning.', 'Every enemy becomes a bad conductor.', (state) => { state.tower.chain += 2; }),

    upgrade('burstOdinUnlock', 'burstOdin', 'unlock', 'Burst Odin', 'Unlock a rail-like volley weapon that fires 3 projectiles per shot. Base damage 7 each.', 'The tower learns to say thunder three times.', (state, mult) => { acd.unlockFamily(state, 'burstOdin', mult); state.tower.burstOdin += 1 * mult; state.tower.burstOdinProjectiles = Math.max(state.tower.burstOdinProjectiles || 3, 3); }),
    upgrade('burstOdinPayload', 'burstOdin', 'scaling', 'Odin Payload Matrix', 'Burst Odin projectile damage increases.', 'Each small rail bolt gets a sharper opinion.', (state, mult) => { state.tower.burstOdin += 0.85 * mult; acd.levelFamily(state, 'burstOdin', mult); }, null, { draft: false }),
    upgrade('burstOdinFour', 'burstOdin', 'evolution', 'Fourfold Odin Volley', 'Burst Odin fires 4 projectiles in each shot.', 'The volley gains another voice.', (state) => { acd.evolveFamily(state, 'burstOdin', 'fourfold'); state.tower.burstOdinProjectiles = Math.max(state.tower.burstOdinProjectiles || 3, 4); }, state => acd.hasFamily(state, 'burstOdin') && (state.tower.burstOdinProjectiles || 3) < 4),
    upgrade('burstOdinFive', 'burstOdin', 'evolution', 'Fivefold Odin Volley', 'Burst Odin fires 5 straight projectiles in each shot.', 'The sky starts counting impacts.', (state) => { acd.evolveFamily(state, 'burstOdin', 'fivefold'); state.tower.burstOdinProjectiles = Math.max(state.tower.burstOdinProjectiles || 3, 5); }, state => acd.familyLevel(state, 'burstOdin') >= 3 && (state.tower.burstOdinProjectiles || 3) < 5),
    upgrade('burstOdinSix', 'burstOdin', 'evolution', 'Sixfold Odin Volley', 'Burst Odin fires 6 straight projectiles in a dense line.', 'The volley becomes a short weather report.', (state) => { acd.evolveFamily(state, 'burstOdin', 'sixfold'); state.tower.burstOdinProjectiles = Math.max(state.tower.burstOdinProjectiles || 3, 6); }, state => acd.familyLevel(state, 'burstOdin') >= 5 && (state.tower.burstOdinProjectiles || 3) < 6),
    modeUpgrade('odinOverdrive', 'burstOdin', 'odinOverdrive', 'Odin Overdrive Core', 'Transforms Burst Odin into faster straight-line volleys.', 'The burst remembers discipline right before impact.', (state, mult) => { state.tower.burstOdin += 0.7 * mult; }),

    upgrade('nebulaCloudUnlock', 'nebulaCloud', 'unlock', 'Nebula Cloud', 'Unlock a large slow gas orb that burns and slows enemies. Base 6 DPS.', 'A small galaxy rolls across the field and makes breathing optional.', (state, mult) => { acd.unlockFamily(state, 'nebulaCloud', mult); state.tower.nebulaCloud += 1 * mult; state.tower.nebulaDps = Math.max(state.tower.nebulaDps || 0, 6 * mult); }),
    upgrade('nebulaCondense', 'nebulaCloud', 'scaling', 'Condensed Nebula Fuel', 'Nebula Cloud burn damage increases.', 'The fog learns how to bite.', (state, mult) => { state.tower.nebulaDps += 2.6 * mult; acd.levelFamily(state, 'nebulaCloud', mult); }, null, { draft: false }),
    upgrade('nebulaRadius', 'nebulaCloud', 'scaling', 'Expanding Vapor Shell', 'Nebula Cloud area radius expands.', 'The cloud politely takes more room.', (state, mult) => { state.tower.nebulaRadius += 12 * mult; acd.levelFamily(state, 'nebulaCloud', mult * 0.45); }, state => acd.hasFamily(state, 'nebulaCloud'), { max: 5 }),
    upgrade('lingeringNebula', 'nebulaCloud', 'evolution', 'Lingering Nebula', 'Nebula orbs last longer and leave stronger slow zones.', 'The fog refuses to be a temporary problem.', (state, mult) => { acd.evolveFamily(state, 'nebulaCloud', 'lingeringNebula'); state.tower.nebulaDps += 1.8 * mult; }, state => acd.familyLevel(state, 'nebulaCloud') >= 3 && !acd.hasEvolution(state, 'nebulaCloud', 'lingeringNebula')),
    modeUpgrade('nebulaBloom', 'nebulaCloud', 'nebulaBloom', 'Nebula Bloom Core', 'Transforms Nebula Cloud into larger pulsing gas orbs.', 'The cloud blooms like a bruise in the stars.', (state, mult) => { state.tower.nebulaRadius += 20; state.tower.nebulaDps += 1.5 * mult; }),

    upgrade('nPulseUnlock', 'nPulse', 'unlock', 'N-Pulse', 'Unlock launched active mines that explode on impact. Base damage 16.', 'The core starts throwing bad ideas at high speed.', (state, mult) => { acd.unlockFamily(state, 'nPulse', mult); state.tower.nPulse += 1 * mult; }),
    upgrade('nPulseCharge', 'nPulse', 'scaling', 'Charged Pulse Mines', 'N-Pulse mine impact damage increases.', 'The thrown mines hum with extremely poor judgment.', (state, mult) => { state.tower.nPulse += 0.8 * mult; acd.levelFamily(state, 'nPulse', mult); }, null, { draft: false }),
    upgrade('nPulseRadius', 'nPulse', 'scaling', 'N-Pulse Blast Lens', 'N-Pulse explosion radius expands.', 'The impact circle makes bigger promises.', (state, mult) => { state.tower.explosiveRadius += 9 * mult; acd.levelFamily(state, 'nPulse', mult * 0.45); }, state => acd.hasFamily(state, 'nPulse'), { max: 5 }),
    upgrade('nPulseCluster', 'nPulse', 'evolution', 'Cluster Pulse Thrower', 'N-Pulse launches one extra active mine per shot.', 'The tower discovers that one warning is rarely enough.', (state) => { acd.evolveFamily(state, 'nPulse', 'clusterPulse'); state.tower.nPulseCount += 1; }, state => acd.familyLevel(state, 'nPulse') >= 3 && !acd.hasEvolution(state, 'nPulse', 'clusterPulse')),
    modeUpgrade('pulseArray', 'nPulse', 'pulseArray', 'N-Pulse Array Core', 'Transforms N-Pulse into faster multi-mine salvos.', 'The thrower becomes a little storm of armed punctuation.', (state, mult) => { state.tower.nPulseCount += 1; state.tower.nPulse += 0.5 * mult; }),

    upgrade('chakramUnlock', 'chakram', 'unlock', 'Void Chakram', 'Unlock a heavy ricocheting void disc.', 'A moon-shaped refusal to leave the battlefield.', (state, mult) => { acd.unlockFamily(state, 'chakram', mult); state.tower.chakram += 1 * mult; }),
    upgrade('chakramOrbit', 'chakram', 'scaling', 'Hungry Orbit Edge', 'Void Chakrams ricochet harder and last longer.', 'The disc keeps finding unfinished business.', (state, mult) => { state.tower.chakram += 0.8 * mult; acd.levelFamily(state, 'chakram', mult); }, null, { draft: false }),
    upgrade('blackMoon', 'chakram', 'evolution', 'Black Moon Return', 'Chakrams curve back through dense packs.', 'The moon comes back angry.', (state, mult) => { acd.evolveFamily(state, 'chakram', 'blackMoon'); state.tower.chakram += 0.6 * mult; }, state => acd.familyLevel(state, 'chakram') >= 3 && !acd.hasEvolution(state, 'chakram', 'blackMoon')),
    modeUpgrade('crescentChakram', 'chakram', 'crescentChakram', 'Crescent Return Engine', 'Transforms chakrams into longer-lived returning discs.', 'The disc leaves, regrets nothing, and returns anyway.', (state, mult) => { state.tower.chakram += 0.7 * mult; }),

    upgrade('bladeUnlock', 'blades', 'unlock', 'Orbiting Blades of Death', 'Unlock spinning blades with a large orbit around the core.', 'A halo of knives signs the perimeter in bright red ink.', (state, mult) => { acd.unlockFamily(state, 'blades', mult); state.tower.blades += 1 * mult; }),
    upgrade('bladeArray', 'blades', 'scaling', 'Deathwheel Array', 'Add more orbiting blade mass and slicing output.', 'The halo learns choreography and very little mercy.', (state, mult) => { state.tower.blades += 0.9 * mult; acd.levelFamily(state, 'blades', mult); }, null, { draft: false }),
    upgrade('cryoSerrations', 'blades', 'evolution', 'Cryo Serrations', 'Blades of Death apply a stacking slow as they cut.', 'Every edge carries a frozen command to stop moving.', (state, mult) => { acd.evolveFamily(state, 'blades', 'cryoSerrations'); state.tower.bladeSlow = Math.min(0.68, state.tower.bladeSlow + 0.18 * mult); }, state => acd.familyLevel(state, 'blades') >= 3 && !acd.hasEvolution(state, 'blades', 'cryoSerrations')),
    upgrade('infernoHoning', 'blades', 'evolution', 'Inferno Honing', 'Blades of Death ignite enemies for burning damage over time.', 'The knives come back smoking.', (state, mult) => { acd.evolveFamily(state, 'blades', 'infernoHoning'); state.tower.bladeBurn += 3.2 * mult; }, state => acd.familyLevel(state, 'blades') >= 3 && !acd.hasEvolution(state, 'blades', 'infernoHoning')),
    modeUpgrade('razorHalo', 'blades', 'razorHalo', 'Razor Halo Engine', 'Transforms the blade turret into a wider, faster defensive orbit.', 'The tower draws a warning circle and enforces it.', (state, mult) => { state.tower.blades += 0.7 * mult; state.tower.bladeSlow = Math.min(0.72, state.tower.bladeSlow + 0.08); }),

    upgrade('mortarUnlock', 'mortar', 'unlock', 'Prism Mortar', 'Unlock arcing blasts against enemy clusters.', 'The shell arrives with a tiny enthusiastic sun.', (state, mult) => { acd.unlockFamily(state, 'mortar', mult); state.tower.mortar += 1 * mult; state.tower.explosive += 0.25 * mult; }),
    upgrade('mortarAlchemy', 'mortar', 'scaling', 'Explosive Alchemy Shells', 'Mortars and explosions grow stronger.', 'The blast radius submits a growth forecast.', (state, mult) => { state.tower.mortar += 0.8 * mult; state.tower.explosive += 0.38 * mult; state.tower.explosiveRadius += 7 * mult; acd.levelFamily(state, 'mortar', mult); }, null, { draft: false }),
    upgrade('mortarRadius', 'mortar', 'scaling', 'Cataclysm Radius Runes', 'Mortar impact radius expands without changing its core damage.', 'The crater negotiates for a larger jurisdiction.', (state, mult) => { state.tower.explosiveRadius += 14 * mult; acd.levelFamily(state, 'mortar', mult * 0.35); }, state => acd.hasFamily(state, 'mortar'), { max: 5 }),
    upgrade('prismCataclysm', 'mortar', 'evolution', 'Prism Cataclysm', 'Mortars leave a brief burning fracture.', 'The crater keeps arguing after impact.', (state, mult) => { acd.evolveFamily(state, 'mortar', 'prismCataclysm'); state.tower.mortar += 0.8 * mult; }, state => acd.familyLevel(state, 'mortar') >= 3 && !acd.hasEvolution(state, 'mortar', 'prismCataclysm')),
    modeUpgrade('nebulaMortar', 'mortar', 'nebulaMortar', 'Nebula Mortar Core', 'Transforms mortar shells into wider blue-violet splash bursts.', 'The shell becomes a small weather system.', (state, mult) => { state.tower.mortar += 0.6 * mult; state.tower.explosiveRadius += 18; }),

    upgrade('aegisUnlock', 'aegis', 'unlock', 'Aegis Lance', 'Unlock a shield-fed lance that fires when pressure rises.', 'Defense gets tired of being passive.', (state, mult) => { acd.unlockFamily(state, 'aegis', mult); state.tower.aegisLance += 1 * mult; improveShield(state, 24 * mult, 24 * mult, 0.35 * mult); }),
    upgrade('aegisBuffer', 'aegis', 'scaling', 'Aegis Buffer Shield', 'Shield capacity and Aegis Lance output increased.', 'Not invincibility. Just enough optimism to be dangerous.', (state, mult) => { improveShield(state, 20 * mult, 20 * mult, 0); state.tower.aegisLance += 0.7 * mult; acd.levelFamily(state, 'aegis', mult); }, null, { draft: false }),
    upgrade('radiantBastion', 'aegis', 'evolution', 'Radiant Bastion', 'Aegis Lance also fires after shield absorbs damage.', 'The shield learns to answer back.', (state, mult) => { acd.evolveFamily(state, 'aegis', 'radiantBastion'); state.tower.aegisLance += 0.8 * mult; }, state => acd.familyLevel(state, 'aegis') >= 3 && !acd.hasEvolution(state, 'aegis', 'radiantBastion')),
    modeUpgrade('mirrorAegis', 'aegis', 'mirrorAegis', 'Mirror Aegis Turret', 'Transforms Aegis into a shield-reflecting turret with stronger counterfire.', 'Defense looks back and the horde dislikes the reflection.', (state, mult) => { state.tower.aegisLance += 0.8 * mult; improveShield(state, 18 * mult, 18 * mult, 0); }),

    upgrade('maxHealth', 'survival', 'scaling', 'Obsidian Battery Ward', 'Max health increased and some HP restored.', 'The core wraps itself in a stubborn magical battery.', (state, mult) => { addTowerStat(state, 'maxHp', 35 * mult); state.tower.hp = Math.min(state.tower.maxHp, state.tower.hp + 45 * mult); }, () => true),
    upgrade('xpGain', 'economy', 'scaling', 'Hungry Archive Lens', 'XP value from kills increased.', 'The tower eats lessons from the dead.', increaseTowerStat('xpGain', 0.18), () => true),
    upgrade('regen', 'survival', 'scaling', 'Self-Repair Homunculus', 'The tower regenerates health over time.', 'A tiny repair wizard lives behind panel seven.', increaseTowerStat('regen', 0.9), () => true),
    upgrade('critChance', 'economy', 'scaling', 'Oracle Probability Engine', 'Critical chance increased for projectile weapons.', 'The tower starts finding the exact rude angle.', (state, mult) => { state.tower.critChance = Math.min(0.82, state.tower.critChance + 0.045 * mult); }, () => true),
    upgrade('critMultiplier', 'economy', 'scaling', 'Glass Impact Calculus', 'Critical hits deal more damage.', 'Every lucky hit learns to be a thesis statement.', (state, mult) => { state.tower.critMult += 0.22 * mult; }, () => true),
    upgrade('shieldMatrix', 'survival', 'shieldModule', 'Aegis Reservoir Matrix', 'Unlock a rechargeable shield reservoir around the core.', 'A blue reserve layer hums behind the main ward.', (state, mult) => { improveShield(state, 55 * mult, 55 * mult, 0.45 * mult); }, state => (state.tower.maxShield || 0) <= 0, { role: 'defense', max: 1 }),
    upgrade('shieldCapacitor', 'survival', 'scaling', 'Aegis Capacitor Runes', 'Shield capacity and current shield increase.', 'The ward grows another ring of patient blue light.', (state, mult) => { improveShield(state, 32 * mult, 32 * mult, 0); }, state => (state.tower.maxShield || 0) > 0, { role: 'defense', max: 6 }),
    upgrade('shieldRecharger', 'survival', 'scaling', 'Self-Winding Aegis Coil', 'Shield recharge improves over time.', 'The shield learns how to breathe between impacts.', (state, mult) => { improveShield(state, 12 * mult, 12 * mult, 0.32 * mult); }, state => (state.tower.maxShield || 0) > 0, { role: 'defense', max: 6 })
  ];

  acd.RELICS = [
    upgrade('relicEmeraldHeart', 'relic', 'relic', 'Emerald Heart Relic', 'Rare relic: max health, regen, and shield stability increased.', 'The core grows a second pulse made of green light.', (state, mult) => {
      state.tower.maxHp += 70 * mult;
      state.tower.hp = Math.min(state.tower.maxHp, state.tower.hp + 70 * mult);
      state.tower.regen += 0.8 * mult;
      improveShield(state, 30 * mult, 30 * mult, 0.2 * mult);
    }, state => !(state.tower.relics || []).some(relic => relic.id === 'relicEmeraldHeart'), { role: 'relic', max: 1, tags: ['relic'] }),
    upgrade('relicBlueArchive', 'relic', 'relic', 'Blue Archive Relic', 'Rare relic: XP gain rises and every owned weapon family gains a level.', 'The tower remembers tactics from runs that never happened.', (state, mult) => {
      state.tower.xpGain += 0.22 * mult;
      Object.keys(state.weaponFamilies).forEach(id => {
        if (acd.hasFamily(state, id)) acd.levelFamily(state, id, 1);
      });
    }, state => !(state.tower.relics || []).some(relic => relic.id === 'relicBlueArchive'), { role: 'relic', max: 1, tags: ['relic'] }),
    upgrade('relicVioletCrown', 'relic', 'relic', 'Violet Crown Relic', 'Rare relic: critical chance, beams, and elite control improve.', 'A crown appears over the core and starts doing math.', (state, mult) => {
      state.tower.critChance = Math.min(0.82, state.tower.critChance + 0.11 * mult);
      state.tower.laser += acd.hasFamily(state, 'laser') ? 1.8 * mult : 0;
      state.tower.chain += acd.hasFamily(state, 'storm') ? 1 : 0;
    }, state => !(state.tower.relics || []).some(relic => relic.id === 'relicVioletCrown'), { role: 'relic', max: 1, tags: ['relic'] }),
    upgrade('relicPrismFamiliar', 'relic', 'relic', 'Prism Familiar Relic', 'Rare relic: unlocks a free drone and improves weapon damage and cadence.', 'A tiny prism wakes up and chooses loyalty.', (state, mult) => {
      acd.unlockFamily(state, 'drones', 0);
      state.tower.droneCount += 1;
      state.tower.damage += 4 * mult;
      state.tower.fireRate *= 1 + 0.08 * mult;
      acd.syncDrones(state);
    }, state => !(state.tower.relics || []).some(relic => relic.id === 'relicPrismFamiliar'), { role: 'relic', max: 1, tags: ['relic'] }),
    upgrade('relicAegisMoon', 'relic', 'relic', 'Aegis Moon Relic', 'Rare relic: shield capacity and defensive counterfire improve.', 'A blue moon locks into orbit around the tower.', (state, mult) => {
      acd.unlockFamily(state, 'aegis', 0);
      improveShield(state, 75 * mult, 75 * mult, 0.35 * mult);
      state.tower.aegisLance += 0.8 * mult;
    }, state => !(state.tower.relics || []).some(relic => relic.id === 'relicAegisMoon'), { role: 'relic', max: 1, tags: ['relic'] })
  ];

  acd.UPGRADES = acd.UPGRADES.concat(acd.RELICS);

  function validateContentDefinitions() {
    const errors = [];
    const families = Object.keys(acd.WEAPON_FAMILIES);

    families.forEach(family => {
      const familyUpgrades = acd.UPGRADES.filter(upgrade => upgrade.family === family);
      if (!acd.WEAPON_FAMILIES[family].startsOwned && !familyUpgrades.some(upgrade => upgrade.kind === 'unlock')) {
        errors.push(`${family} is missing an unlock upgrade`);
      }
      if (!familyUpgrades.some(upgrade => upgrade.kind === 'scaling')) {
        errors.push(`${family} is missing a scaling upgrade`);
      }
      if (!familyUpgrades.some(upgrade => upgrade.kind === 'evolution')) {
        errors.push(`${family} is missing an evolution upgrade`);
      }
      if (!familyUpgrades.some(upgrade => upgrade.role === 'turret')) {
        errors.push(`${family} is missing a turret upgrade`);
      }
    });

    Object.keys(acd.TURRET_MODES).forEach(modeId => {
      const mode = acd.TURRET_MODES[modeId];
      if (!acd.WEAPON_FAMILIES[mode.family]) errors.push(`${modeId} references unknown family ${mode.family}`);
      if (!acd.UPGRADES.some(upgrade => upgrade.id === modeId && upgrade.role === 'turret')) {
        errors.push(`${modeId} does not have a matching turret upgrade`);
      }
    });

    acd.UPGRADES.forEach(upgradeDef => {
      if (!['survival', 'economy', 'relic'].includes(upgradeDef.family) && !acd.WEAPON_FAMILIES[upgradeDef.family]) {
        errors.push(`${upgradeDef.id} references unknown family ${upgradeDef.family}`);
      }
    });

    Object.keys(acd.ENEMY_TYPES).forEach(type => {
      const enemy = acd.ENEMY_TYPES[type];
      if (enemy.auraResist !== undefined && (!Number.isFinite(enemy.auraResist) || enemy.auraResist < 0 || enemy.auraResist > 0.95)) {
        errors.push(`${type} has invalid auraResist`);
      }
      if (enemy.adaptiveResist !== undefined && (!Number.isFinite(enemy.adaptiveResist) || enemy.adaptiveResist < 0 || enemy.adaptiveResist > 0.95)) {
        errors.push(`${type} has invalid adaptiveResist`);
      }
    });

    return { valid: errors.length === 0, errors };
  }

  acd.addTowerStat = addTowerStat;
  acd.multiplyTowerStat = multiplyTowerStat;
  acd.increaseTowerStat = increaseTowerStat;
  acd.multiplyTowerStatBy = multiplyTowerStatBy;
  acd.unlockFamilyWithStat = unlockFamilyWithStat;
  acd.levelFamilyWithStat = levelFamilyWithStat;
  acd.addTurretMode = addTurretMode;
  acd.improveShield = improveShield;
  acd.validateContentDefinitions = validateContentDefinitions;
})(typeof window !== 'undefined' ? window : globalThis);
