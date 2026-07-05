(function installNeonArcaneCoreDefenseState(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function createWeaponFamilies() {
    return Object.keys(acd.WEAPON_FAMILIES).reduce((families, id) => {
      const family = acd.WEAPON_FAMILIES[id];
      families[id] = {
        owned: !!family.startsOwned,
        level: family.startsOwned ? 1 : 0,
        evolutions: []
      };
      return families;
    }, {});
  }

  function familyState(state, id) {
    if (!state.weaponFamilies[id]) {
      state.weaponFamilies[id] = { owned: false, level: 0, evolutions: [] };
    }
    return state.weaponFamilies[id];
  }

  function hasFamily(state, id) {
    if (!state || !state.weaponFamilies || !state.weaponFamilies[id]) return false;
    return !!state.weaponFamilies[id].owned;
  }

  function isFamilyActive(state, id) {
    return hasFamily(state, id) && !(state.suppressedFamilies && state.suppressedFamilies.has(id));
  }

  function unlockFamily(state, id, levelGain) {
    const family = familyState(state, id);
    family.owned = true;
    family.level = Math.max(family.level, 1) + (levelGain || 0);
    if (!state.activeTalentFamily || !acd.hasFamily(state, state.activeTalentFamily)) state.activeTalentFamily = id;
    return family;
  }

  function levelFamily(state, id, amount) {
    const family = unlockFamily(state, id, 0);
    family.level += amount || 1;
    return family.level;
  }

  function familyLevel(state, id) {
    return familyState(state, id).level;
  }

  function hasEvolution(state, id, evolution) {
    return familyState(state, id).evolutions.includes(evolution);
  }

  function evolveFamily(state, id, evolution) {
    const family = unlockFamily(state, id, 0);
    if (!family.evolutions.includes(evolution)) family.evolutions.push(evolution);
    family.level += 1;
    return family;
  }

  function starterWeaponConfig(starterId) {
    const starters = acd.STARTER_WEAPONS || [];
    return starters.find(starter => starter.id === starterId || starter.family === starterId) || starters[0] || null;
  }

  function applyStartingWeapon(state, starterId) {
    const starter = starterWeaponConfig(starterId || 'railgun');
    if (!starter) return null;
    starter.apply(state);
    state.startingWeapon = starter.id;
    state.activeTalentFamily = starter.family;
    return starter;
  }

  function createRun(seed, viewport, starterId) {
    const bounds = viewport || {
      width: global.innerWidth || 960,
      height: global.innerHeight || 640
    };
    const core = { x: 0, y: 0 };

    const state = {
      mode: 'playing',
      rng: acd.createRng(seed),
      seed,
      bounds,
      core,
      center: core,
      time: 0,
      spawnTimer: 2.2,
      bossTimer: acd.OPENING.firstBossAt,
      mutationTimer: acd.OPENING.firstMutationAt,
      weaponRuntime: {},
      weaponFamilies: createWeaponFamilies(),
      suppressedFamilies: new Set(),
      enemyShots: [],
      threat: 1,
      camera: {
        zoom: 1,
        targetZoom: 1,
        enemyVisualScale: 1,
        targetEnemyVisualScale: 1,
        progression: 0
      },
      safetyPulseTimer: acd.OPENING.safetyPulseCooldown,
      kills: 0,
      pendingUpgrades: [],
      activeTalentFamily: 'railgun',
      weaponTalents: {},
      upgradeCount: 0,
      enemies: [],
      bullets: [],
      particles: [],
      xpOrbs: [],
      shardOrbs: [],
      mines: [],
      beams: [],
      floatTexts: [],
      drones: [],
      activeMutations: [],
      currentMutation: null,
      pressure: 0,
      totalDamageDealt: 0,
      familyDamageDealt: {},
      log: [],
      tower: {
        hp: 210,
        maxHp: 210,
        level: 1,
        xp: 0,
        xpNext: 11,
        xpGain: 1.12,
        arcaneShards: 0,
        shardPity: 0,
        damage: 13,
        fireRate: 0.82,
        fireTimer: 0,
        range: 430,
        bulletSpeed: 520,
        projectiles: 1,
        pierce: 0,
        ricochet: 0,
        explosive: 0,
        explosiveRadius: 44,
        chain: 0,
        critChance: 0.05,
        critMult: 2,
        slowField: 0,
        droneCount: 0,
        laser: 0,
        flameRing: 0,
        mineLayer: 0,
        mineTimer: 0,
        sniper: 0,
        sniperTimer: 0,
        stormTimer: 0,
        burstOdin: 0,
        burstOdinTimer: 0,
        burstOdinProjectiles: 3,
        nebulaCloud: 0,
        nebulaTimer: 0,
        nebulaRadius: 72,
        nebulaDps: 0,
        nPulse: 0,
        nPulseTimer: 0,
        nPulseCount: 1,
        chakram: 0,
        chakramTimer: 0,
        blades: 0,
        bladeSlow: 0,
        bladeBurn: 0,
        mortar: 0,
        mortarTimer: 0,
        aegisLance: 0,
        aegisTimer: 0,
        shield: 0,
        maxShield: 0,
        shieldRegen: 0,
        regen: 0.45,
        upgradeCounts: {},
        upgradesTaken: [],
        turretModes: {},
        relics: []
      }
    };

    applyStartingWeapon(state, starterId || 'railgun');
    return state;
  }

  acd.createWeaponFamilies = createWeaponFamilies;
  acd.familyState = familyState;
  acd.hasFamily = hasFamily;
  acd.isFamilyActive = isFamilyActive;
  acd.unlockFamily = unlockFamily;
  acd.levelFamily = levelFamily;
  acd.familyLevel = familyLevel;
  acd.hasEvolution = hasEvolution;
  acd.evolveFamily = evolveFamily;
  acd.starterWeaponConfig = starterWeaponConfig;
  acd.applyStartingWeapon = applyStartingWeapon;
  acd.createRun = createRun;
})(typeof window !== 'undefined' ? window : globalThis);
