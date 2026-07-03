(function installNeonArcaneCoreDefenseConfig(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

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
    forbiddenEnemies: ['tank', 'splitter', 'warden', 'phaser', 'leecher', 'artillery', 'nullMoth', 'harbinger', 'glider', 'shieldbearer', 'healer', 'blink', 'hexproof', 'carrier'],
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
    basic: { radius: 12, speed: 36, hp: 10, damage: 2.6, xp: 5.5, color: '#68f5ff', shape: 3 },
    fast: { radius: 9, speed: 72, hp: 7, damage: 2.8, xp: 5.5, color: '#ffd166', shape: 4 },
    tank: { radius: 19, speed: 22, hp: 54, damage: 7, xp: 9, color: '#ff4d7d', shape: 6 },
    swarm: { radius: 7, speed: 61, hp: 4, damage: 1.8, xp: 3, color: '#5dff9f', shape: 5 },
    splitter: { radius: 14, speed: 38, hp: 20, damage: 5, xp: 8, color: '#b36cff', shape: 5 },
    glider: { radius: 13, speed: 44, hp: 18, damage: 3.8, xp: 7, color: '#8bd3ff', shape: 4, orbit: true },
    shieldbearer: { radius: 17, speed: 28, hp: 42, damage: 5.5, xp: 11, color: '#9bf6ff', shape: 6, support: true },
    healer: { radius: 15, speed: 31, hp: 34, damage: 4.5, xp: 10, color: '#a7ff83', shape: 5, healer: true },
    blink: { radius: 11, speed: 45, hp: 21, damage: 6, xp: 9, color: '#ff8bd2', shape: 3, blink: true },
    hexproof: { radius: 15, speed: 35, hp: 32, damage: 5, xp: 10, color: '#c7d2fe', shape: 7, slowImmune: true, auraResist: 0.55 },
    carrier: { radius: 16, speed: 33, hp: 38, damage: 5.5, xp: 12, color: '#ffb86b', shape: 5, carrier: true },
    warden: { radius: 16, speed: 28, hp: 42, damage: 4.5, xp: 11, color: '#66d9ff', shape: 6, support: true },
    phaser: { radius: 11, speed: 49, hp: 24, damage: 4.2, xp: 8, color: '#d78bff', shape: 4 },
    leecher: { radius: 13, speed: 42, hp: 31, damage: 5.5, xp: 9, color: '#ff6fb0', shape: 5 },
    artillery: { radius: 18, speed: 19, hp: 55, damage: 6.5, xp: 12, color: '#ff9f4d', shape: 4, ranged: true },
    nullMoth: { radius: 15, speed: 35, hp: 38, damage: 4.8, xp: 12, color: '#c3d6de', shape: 7, support: true },
    boss: { radius: 34, speed: 18, hp: 310, damage: 16, xp: 62, color: '#ffffff', shape: 8, boss: true },
    harbinger: { radius: 39, speed: 17, hp: 380, damage: 18, xp: 82, color: '#ffd166', shape: 9, boss: true }
  };

  acd.WEAPON_FAMILIES = {
    railgun: { id: 'railgun', name: 'Railgun', startsOwned: true },
    laser: { id: 'laser', name: 'Laser', startsOwned: false },
    drones: { id: 'drones', name: 'Drones', startsOwned: false },
    mines: { id: 'mines', name: 'Mines', startsOwned: false },
    aura: { id: 'aura', name: 'Flame/Frost Aura', startsOwned: false },
    sniper: { id: 'sniper', name: 'Sniper', startsOwned: false },
    storm: { id: 'storm', name: 'Storm Conduit', startsOwned: false },
    chakram: { id: 'chakram', name: 'Void Chakram', startsOwned: false },
    mortar: { id: 'mortar', name: 'Prism Mortar', startsOwned: false },
    aegis: { id: 'aegis', name: 'Aegis Lance', startsOwned: false }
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
      isUseful: settings.isUseful || (() => true),
      requires: requires || (state => kind === 'unlock' ? !acd.hasFamily(state, family) : acd.hasFamily(state, family)),
      apply
    };
  }

  acd.UPGRADES = [
    upgrade('railgunDamage', 'railgun', 'scaling', 'Prismatic Warhead', 'Railgun damage and pressure control increased.', 'Raw neon force with a little forbidden wizardry.', (state, mult) => { state.tower.damage += 5 * mult; acd.levelFamily(state, 'railgun', mult); }),
    upgrade('railgunCadence', 'railgun', 'scaling', 'Chrono Trigger Gear', 'Railgun fire rate increased.', 'The barrel remembers firing before it actually fires.', (state, mult) => { state.tower.fireRate *= 1 + 0.18 * mult; acd.levelFamily(state, 'railgun', mult); }),
    upgrade('railgunMultishot', 'railgun', 'scaling', 'Twin Cannon', 'Railgun gains extra projectiles.', 'One barrel is sensible. More barrels are science.', (state, mult) => { state.tower.projectiles += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'railgun', mult); }),
    upgrade('railgunPierce', 'railgun', 'scaling', 'Piercing Star Bolts', 'Railgun shots pierce more enemies.', 'The projectile refuses to accept that matter is in its way.', (state, mult) => { state.tower.pierce += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'railgun', mult); }),
    upgrade('phaseLance', 'railgun', 'evolution', 'Phase Lance', 'Railgun shots partially ignore shields and punch harder.', 'The shot leaves before the armor realizes it has been hit.', (state, mult) => { acd.evolveFamily(state, 'railgun', 'phaseLance'); state.tower.damage += 4 * mult; }, state => acd.familyLevel(state, 'railgun') >= 3 && !acd.hasEvolution(state, 'railgun', 'phaseLance')),
    upgrade('starSplitter', 'railgun', 'evolution', 'Star Splitter', 'Railgun volleys gain an extra splitting projectile.', 'The barrel draws a constellation and fires through it.', (state) => { acd.evolveFamily(state, 'railgun', 'starSplitter'); state.tower.projectiles += 1; }, state => acd.familyLevel(state, 'railgun') >= 3 && !acd.hasEvolution(state, 'railgun', 'starSplitter')),

    upgrade('laserUnlock', 'laser', 'unlock', 'Continuous Leyline Laser', 'Unlock a continuous beam that burns the nearest enemy.', 'A straight line between science and witchcraft.', (state, mult) => { acd.unlockFamily(state, 'laser', mult); state.tower.laser += 4 * mult; }),
    upgrade('laserFocus', 'laser', 'scaling', 'Focusing Witchglass', 'Laser damage and tracking intensity increased.', 'The beam stops asking politely.', (state, mult) => { state.tower.laser += 3.6 * mult; acd.levelFamily(state, 'laser', mult); }),
    upgrade('laserPrism', 'laser', 'evolution', 'Prismatic Split Beam', 'Laser burns a second nearby enemy.', 'A single beam learns to become an argument.', (state, mult) => { acd.evolveFamily(state, 'laser', 'splitBeam'); state.tower.laser += 2 * mult; }, state => acd.familyLevel(state, 'laser') >= 3 && !acd.hasEvolution(state, 'laser', 'splitBeam')),

    upgrade('droneUnlock', 'drones', 'unlock', 'Orbital Familiar Drone', 'Unlock an orbiting drone that shoots enemies.', 'A little machine familiar, loyal and deeply over-caffeinated.', (state) => { acd.unlockFamily(state, 'drones', 1); state.tower.droneCount += 1; acd.syncDrones(state); }),
    upgrade('droneSwarm', 'drones', 'scaling', 'Familiar Swarm Protocol', 'Add more drones and improve their uptime.', 'The familiars unionize into a tactical doctrine.', (state, mult) => { state.tower.droneCount += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'drones', mult); acd.syncDrones(state); }),
    upgrade('guardianSwarm', 'drones', 'evolution', 'Guardian Swarm', 'Drones also recharge a trickle of shield.', 'Tiny guardians orbit with worrying dedication.', (state, mult) => { acd.evolveFamily(state, 'drones', 'guardianSwarm'); state.tower.shield += 12 * mult; }, state => acd.familyLevel(state, 'drones') >= 3 && !acd.hasEvolution(state, 'drones', 'guardianSwarm')),

    upgrade('mineUnlock', 'mines', 'unlock', 'Rune Mine Layer', 'Unlock periodic explosive mines around the core.', 'The floor becomes a bad place to make decisions.', (state) => { acd.unlockFamily(state, 'mines', 1); state.tower.mineLayer += 1; }),
    upgrade('mineBloom', 'mines', 'scaling', 'Violet Mine Bloom', 'Mines arm faster and hit harder.', 'The floor has follow-up questions.', (state, mult) => { state.tower.mineLayer += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'mines', mult); }),
    upgrade('singularityMines', 'mines', 'evolution', 'Singularity Mines', 'Mines pull enemies before detonation.', 'Gravity briefly chooses a side.', (state) => { acd.evolveFamily(state, 'mines', 'singularityMines'); state.tower.mineLayer += 1; }, state => acd.familyLevel(state, 'mines') >= 3 && !acd.hasEvolution(state, 'mines', 'singularityMines')),

    upgrade('auraUnlock', 'aura', 'unlock', 'Solar Flame Ring', 'Unlock a damaging aura around the core.', 'A magic circle with serious personal-space issues.', (state, mult) => { acd.unlockFamily(state, 'aura', mult); state.tower.flameRing += 6 * mult; }),
    upgrade('frostGravity', 'aura', 'scaling', 'Gravity Frost Field', 'Aura damage rises and nearby enemies slow.', 'The air thickens into cold blue syrup.', (state, mult) => { state.tower.flameRing += 3 * mult; state.tower.slowField = Math.min(0.75, state.tower.slowField + 0.11 * mult); acd.levelFamily(state, 'aura', mult); }),
    upgrade('arcaneFortress', 'aura', 'evolution', 'Arcane Fortress', 'Aura expands and converts pressure into shield pulses.', 'The core becomes a castle with excellent lighting.', (state, mult) => { acd.evolveFamily(state, 'aura', 'arcaneFortress'); state.tower.flameRing += 5 * mult; }, state => acd.familyLevel(state, 'aura') >= 3 && !acd.hasEvolution(state, 'aura', 'arcaneFortress')),

    upgrade('sniperUnlock', 'sniper', 'unlock', 'Sniper Barrel of the Ninth Star', 'Unlock a periodic devastating long-range shot.', 'Slow, rude, accurate, and extremely bright.', (state, mult) => { acd.unlockFamily(state, 'sniper', mult); state.tower.sniper += 1 * mult; }),
    upgrade('sniperOracle', 'sniper', 'scaling', 'Oracle Critical Matrix', 'Sniper and railgun critical pressure increased.', 'The tower calculates exactly where destiny is softest.', (state, mult) => { state.tower.critChance = Math.min(0.7, state.tower.critChance + 0.055 * mult); state.tower.sniper += 0.45 * mult; acd.levelFamily(state, 'sniper', mult); }),
    upgrade('glassStar', 'sniper', 'evolution', 'Glass Star Cannon', 'Sniper beams splash into nearby enemies.', 'One perfect shot becomes everyone else\'s problem.', (state, mult) => { acd.evolveFamily(state, 'sniper', 'glassStar'); state.tower.sniper += 0.8 * mult; }, state => acd.familyLevel(state, 'sniper') >= 3 && !acd.hasEvolution(state, 'sniper', 'glassStar')),

    upgrade('stormUnlock', 'storm', 'unlock', 'Shock Chain Glyph', 'Unlock a storm conduit that arcs lightning between enemies.', 'The tower invents a group project for electricity.', (state, mult) => { acd.unlockFamily(state, 'storm', mult); state.tower.chain += Math.max(1, Math.floor(mult)); }),
    upgrade('stormConductor', 'storm', 'scaling', 'Storm Conductor Coils', 'Storm arcs jump farther and hit more targets.', 'The air starts taking attendance.', (state, mult) => { state.tower.chain += Math.max(1, Math.floor(mult)); acd.levelFamily(state, 'storm', mult); }),
    upgrade('thunderWeb', 'storm', 'evolution', 'Thunder Web', 'Storm arcs periodically web whole clusters.', 'The battlefield becomes a circuit diagram.', (state) => { acd.evolveFamily(state, 'storm', 'thunderWeb'); state.tower.chain += 1; }, state => acd.familyLevel(state, 'storm') >= 3 && !acd.hasEvolution(state, 'storm', 'thunderWeb')),

    upgrade('chakramUnlock', 'chakram', 'unlock', 'Void Chakram', 'Unlock a heavy ricocheting void disc.', 'A moon-shaped refusal to leave the battlefield.', (state, mult) => { acd.unlockFamily(state, 'chakram', mult); state.tower.chakram += 1 * mult; }),
    upgrade('chakramOrbit', 'chakram', 'scaling', 'Hungry Orbit Edge', 'Void Chakrams ricochet harder and last longer.', 'The disc keeps finding unfinished business.', (state, mult) => { state.tower.chakram += 0.8 * mult; acd.levelFamily(state, 'chakram', mult); }),
    upgrade('blackMoon', 'chakram', 'evolution', 'Black Moon Return', 'Chakrams curve back through dense packs.', 'The moon comes back angry.', (state, mult) => { acd.evolveFamily(state, 'chakram', 'blackMoon'); state.tower.chakram += 0.6 * mult; }, state => acd.familyLevel(state, 'chakram') >= 3 && !acd.hasEvolution(state, 'chakram', 'blackMoon')),

    upgrade('mortarUnlock', 'mortar', 'unlock', 'Prism Mortar', 'Unlock arcing blasts against enemy clusters.', 'The shell arrives with a tiny enthusiastic sun.', (state, mult) => { acd.unlockFamily(state, 'mortar', mult); state.tower.mortar += 1 * mult; state.tower.explosive += 0.25 * mult; }),
    upgrade('mortarAlchemy', 'mortar', 'scaling', 'Explosive Alchemy Shells', 'Mortars and explosions grow stronger.', 'The blast radius submits a growth forecast.', (state, mult) => { state.tower.mortar += 0.8 * mult; state.tower.explosive += 0.38 * mult; state.tower.explosiveRadius += 7 * mult; acd.levelFamily(state, 'mortar', mult); }),
    upgrade('prismCataclysm', 'mortar', 'evolution', 'Prism Cataclysm', 'Mortars leave a brief burning fracture.', 'The crater keeps arguing after impact.', (state, mult) => { acd.evolveFamily(state, 'mortar', 'prismCataclysm'); state.tower.mortar += 0.8 * mult; }, state => acd.familyLevel(state, 'mortar') >= 3 && !acd.hasEvolution(state, 'mortar', 'prismCataclysm')),

    upgrade('aegisUnlock', 'aegis', 'unlock', 'Aegis Lance', 'Unlock a shield-fed lance that fires when pressure rises.', 'Defense gets tired of being passive.', (state, mult) => { acd.unlockFamily(state, 'aegis', mult); state.tower.aegisLance += 1 * mult; state.tower.shield += 15 * mult; }),
    upgrade('aegisBuffer', 'aegis', 'scaling', 'Aegis Buffer Shield', 'Shield capacity and Aegis Lance output increased.', 'Not invincibility. Just enough optimism to be dangerous.', (state, mult) => { state.tower.shield += 20 * mult; state.tower.aegisLance += 0.7 * mult; acd.levelFamily(state, 'aegis', mult); }),
    upgrade('radiantBastion', 'aegis', 'evolution', 'Radiant Bastion', 'Aegis Lance also fires after shield absorbs damage.', 'The shield learns to answer back.', (state, mult) => { acd.evolveFamily(state, 'aegis', 'radiantBastion'); state.tower.aegisLance += 0.8 * mult; }, state => acd.familyLevel(state, 'aegis') >= 3 && !acd.hasEvolution(state, 'aegis', 'radiantBastion')),

    upgrade('maxHealth', 'survival', 'scaling', 'Obsidian Battery Ward', 'Max health increased and some HP restored.', 'The core wraps itself in a stubborn magical battery.', (state, mult) => { state.tower.maxHp += 35 * mult; state.tower.hp = Math.min(state.tower.maxHp, state.tower.hp + 45 * mult); }, () => true),
    upgrade('xpGain', 'economy', 'scaling', 'Hungry Archive Lens', 'XP value from kills increased.', 'The tower eats lessons from the dead.', (state, mult) => { state.tower.xpGain += 0.18 * mult; }, () => true),
    upgrade('regen', 'survival', 'scaling', 'Self-Repair Homunculus', 'The tower regenerates health over time.', 'A tiny repair wizard lives behind panel seven.', (state, mult) => { state.tower.regen += 0.9 * mult; }, () => true)
  ];
})(typeof window !== 'undefined' ? window : globalThis);
