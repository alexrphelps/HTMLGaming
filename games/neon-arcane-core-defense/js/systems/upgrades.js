(function installNeonArcaneCoreDefenseUpgrades(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function rarityColor(key) {
    return key === 'legendary' ? '#ffd166' : key === 'epic' ? '#b36cff' : key === 'rare' ? '#68f5ff' : '#c3d6de';
  }

  function rollRarity(state) {
    const levelBias = Math.max(0, state.tower.level - 3);
    return acd.weightedChoice(acd.RARITIES, state.rng, rarity => {
      if (rarity.key === 'legendary') return rarity.weight + levelBias * 0.7;
      if (rarity.key === 'epic') return rarity.weight + levelBias * 1.2;
      return rarity.weight;
    });
  }

  function findUpgrade(id) {
    return acd.UPGRADES.find(upgrade => upgrade.id === id) || null;
  }

  function findRarity(key) {
    return acd.RARITIES.find(rarity => rarity.key === key) || acd.RARITIES[0];
  }

  function isUpgradeUseful(state, upgrade) {
    if (!upgrade) return false;
    const count = state.tower.upgradeCounts[upgrade.id] || 0;
    if (count >= upgrade.max) return false;
    if (state.tower.level < upgrade.minLevel) return false;
    if (upgrade.excludes.some(id => (state.tower.upgradeCounts[id] || 0) > 0)) return false;
    return (!upgrade.requires || upgrade.requires(state)) && upgrade.isUseful(state);
  }

  function choiceFromUpgrade(state, upgrade) {
    const rarity = upgrade.kind === 'relic' ? findRarity('rare') : rollRarity(state);
    const effectiveMult = upgrade.kind === 'relic' ? rarity.mult * relicPowerScale(state) : rarity.mult;
    return {
      id: upgrade.id,
      family: upgrade.family,
      kind: upgrade.kind,
      role: upgrade.role,
      name: upgrade.name,
      desc: upgrade.desc,
      flavour: upgrade.flavour,
      tags: upgrade.tags || [],
      statLines: upgrade.statLines || [],
      rarity,
      rarityKey: rarity.key,
      mult: effectiveMult
    };
  }

  function relicPowerScale(state) {
    const level = state && state.tower ? state.tower.level : 1;
    if (level <= 5) return 0.74;
    if (level <= 10) return 0.88;
    return 1;
  }

  function weightedUpgradePick(state, pool) {
    return acd.weightedChoice(pool, state.rng, upgrade => {
      let weight = 10;
      if (upgrade.kind === 'unlock') weight += state.tower.level <= 5 ? 16 : 6;
      if (upgrade.kind === 'scaling') weight += acd.hasFamily(state, upgrade.family) ? 10 : 0;
      if (upgrade.kind === 'evolution') weight += 18 + state.tower.level;
      if (upgrade.kind === 'relic') weight += 60;
      if (upgrade.family === 'survival' && state.tower.hp < state.tower.maxHp * 0.72) weight += 18;
      if (upgrade.id === 'shieldMatrix' && state.tower.level <= 8) weight += 14;
      if (upgrade.id === 'shieldCapacitor' && state.pressure >= 8) weight += 10;
      if (upgrade.id === 'shieldRecharger' && state.tower.maxShield > 0) weight += 8;
      if (upgrade.family === 'economy') weight += state.tower.level >= 3 && state.tower.level <= 9 ? 9 : 2;
      return Math.max(1, weight);
    });
  }

  function isRelicLevel(state) {
    return !!state && !!state.tower && state.tower.level > 1 && state.tower.level % 5 === 0;
  }

  function isWeaponScalingUpgrade(upgrade) {
    return !!upgrade && upgrade.kind === 'scaling' && !!acd.WEAPON_FAMILIES[upgrade.family];
  }

  function normalDraftPool(state) {
    return acd.UPGRADES.filter(upgrade => (
      upgrade.kind !== 'relic'
      && upgrade.draft !== false
      && !isWeaponScalingUpgrade(upgrade)
      && isUpgradeUseful(state, upgrade)
    ));
  }

  function generateRelicChoices(state) {
    const choices = [];
    const used = new Set();
    let pool = acd.RELICS.filter(upgrade => isUpgradeUseful(state, upgrade));

    while (choices.length < 3 && pool.length > 0) {
      const upgrade = weightedUpgradePick(state, pool);
      if (!upgrade || used.has(upgrade.id)) break;
      used.add(upgrade.id);
      choices.push(choiceFromUpgrade(state, upgrade));
      pool = pool.filter(next => !used.has(next.id));
    }

    pool = normalDraftPool(state).filter(upgrade => !used.has(upgrade.id));
    while (choices.length < 3 && pool.length > 0) {
      const upgrade = weightedUpgradePick(state, pool);
      if (!upgrade || used.has(upgrade.id)) break;
      used.add(upgrade.id);
      choices.push(choiceFromUpgrade(state, upgrade));
      pool = pool.filter(next => !used.has(next.id));
    }

    state.pendingUpgrades = choices;
    return choices;
  }

  function generateUpgradeChoices(state) {
    if (isRelicLevel(state)) return generateRelicChoices(state);

    const choices = [];
    const used = new Set();
    let pool = normalDraftPool(state);

    while (choices.length < 3 && pool.length > 0) {
      const directCount = choices.filter(choice => ['power', 'weapon', 'capstone', 'turret'].includes(choice.role)).length;
      const nonPowerCount = choices.filter(choice => ['defense', 'economy'].includes(choice.role)).length;
      const unlocksOwned = Object.values(state.weaponFamilies).filter(family => family.owned).length;
      const needsWeapon = choices.length < 2 && unlocksOwned < 4;
      const needsEarlyPower = state.tower.level <= 3 && directCount < 2;
      const unlockPool = pool.filter(upgrade => upgrade.kind === 'unlock');
      const powerPool = pool.filter(upgrade => ['power', 'weapon', 'turret'].includes(upgrade.role));
      const candidatePool = needsWeapon && unlockPool.length > 0
        ? unlockPool
        : needsEarlyPower && powerPool.length > 0
          ? powerPool
          : nonPowerCount >= 2
            ? pool.filter(upgrade => !['defense', 'economy'].includes(upgrade.role))
            : pool;
      const upgrade = weightedUpgradePick(state, candidatePool);

      if (!upgrade || used.has(upgrade.id)) break;
      used.add(upgrade.id);
      choices.push(choiceFromUpgrade(state, upgrade));
      pool = pool.filter(next => !used.has(next.id));
    }

    state.pendingUpgrades = choices;
    return choices;
  }

  function applyUpgrade(state, upgradeId, rarityKey) {
    const upgrade = findUpgrade(upgradeId);
    if (!isUpgradeUseful(state, upgrade)) return false;

    const rarity = findRarity(rarityKey || 'common');
    const mult = upgrade.kind === 'relic' ? rarity.mult * relicPowerScale(state) : rarity.mult;
    const previousFireRate = state.tower.fireRate;
    upgrade.apply(state, mult);
    if ((state.tower.fireRate !== previousFireRate || upgrade.id === 'railgunCadence') && acd.clampRailgunFireTimer) {
      acd.clampRailgunFireTimer(state);
    }
    state.tower.upgradeCounts[upgrade.id] = (state.tower.upgradeCounts[upgrade.id] || 0) + 1;
    state.tower.upgradesTaken.push(`${upgrade.name} [${rarity.label}]`);
    if (upgrade.kind === 'relic') {
      state.tower.relics.push({
        id: upgrade.id,
        name: upgrade.name,
        desc: upgrade.desc,
        powerScale: relicPowerScale(state)
      });
    }
    state.upgradeCount++;
    return true;
  }

  function chooseUpgrade(state, upgradeId) {
    if (!state || state.mode !== 'levelUp') return false;

    const chosen = state.pendingUpgrades.find(upgrade => upgrade.id === upgradeId);
    if (!chosen) return false;

    const applied = applyUpgrade(state, chosen.id, chosen.rarityKey);
    if (!applied) return false;

    acd.addFloatText(state, state.center.x, state.center.y - 90, chosen.name, rarityColor(chosen.rarityKey), 18);
    acd.burst(state, state.center.x, state.center.y, 60, rarityColor(chosen.rarityKey), 2.4);
    state.pendingUpgrades = [];
    state.mode = 'playing';
    return true;
  }

  function deriveBuildName(state) {
    const tower = state.tower;
    const tags = [];

    if (acd.hasEvolution(state, 'railgun', 'phaseLance') || acd.hasEvolution(state, 'railgun', 'starSplitter') || tower.pierce >= 2) tags.push('Star Rail Core');
    if (acd.hasEvolution(state, 'laser', 'splitBeam') || tower.laser > 7) tags.push('Prism Leyline');
    if (acd.hasEvolution(state, 'drones', 'guardianSwarm') || tower.droneCount >= 2) tags.push('Familiar Swarm');
    if (acd.hasEvolution(state, 'mines', 'singularityMines') || tower.mineLayer > 1) tags.push('Rune Minefield');
    if (acd.hasEvolution(state, 'aura', 'arcaneFortress') || tower.flameRing > 7 || tower.slowField > 0.2) tags.push('Arcane Fortress');
    if (acd.hasEvolution(state, 'sniper', 'glassStar') || tower.sniper > 1) tags.push('Glass Star Cannon');
    if (acd.hasEvolution(state, 'storm', 'thunderWeb') || tower.chain >= 2) tags.push('Thunder Web');
    if (acd.hasEvolution(state, 'burstOdin', 'sixfold') || tower.burstOdinProjectiles >= 5) tags.push('Burst Odin');
    if (acd.hasEvolution(state, 'nebulaCloud', 'lingeringNebula') || tower.nebulaCloud > 1) tags.push('Nebula Cloud');
    if (acd.hasEvolution(state, 'nPulse', 'clusterPulse') || tower.nPulseCount > 1) tags.push('N-Pulse Array');
    if (acd.hasEvolution(state, 'chakram', 'blackMoon') || tower.chakram > 1) tags.push('Black Moon Reactor');
    if (acd.hasEvolution(state, 'blades', 'infernoHoning') || acd.hasEvolution(state, 'blades', 'cryoSerrations') || tower.blades > 1) tags.push('Deathwheel Halo');
    if (acd.hasEvolution(state, 'mortar', 'prismCataclysm') || tower.mortar > 1) tags.push('Prism Cataclysm');
    if (acd.hasEvolution(state, 'aegis', 'radiantBastion') || tower.aegisLance > 1) tags.push('Radiant Bastion');
    if (tower.xpGain > 1.5) tags.push('Hungry Archive');

    return tags.slice(0, 3).join(' / ') || 'Awakening Core';
  }

  acd.rarityColor = rarityColor;
  acd.rollRarity = rollRarity;
  acd.isRelicLevel = isRelicLevel;
  acd.isWeaponScalingUpgrade = isWeaponScalingUpgrade;
  acd.relicPowerScale = relicPowerScale;
  acd.isUpgradeUseful = isUpgradeUseful;
  acd.generateRelicChoices = generateRelicChoices;
  acd.generateUsefulUpgradeChoices = generateUpgradeChoices;
  acd.generateUpgradeChoices = generateUpgradeChoices;
  acd.applyUpgrade = applyUpgrade;
  acd.chooseUpgrade = chooseUpgrade;
  acd.deriveBuildName = deriveBuildName;
})(typeof window !== 'undefined' ? window : globalThis);
