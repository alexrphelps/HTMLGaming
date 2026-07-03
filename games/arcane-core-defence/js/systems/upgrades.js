(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;

  const RARITY_WEIGHT = {
    common: 7,
    rare: 3.2,
    epic: 1.35,
    legendary: 0.38
  };

  function rarityWeight(upgrade, level) {
    const lateBonus = Math.min(2.2, level / 8);
    if (upgrade.rarity === 'legendary') return RARITY_WEIGHT.legendary * Math.max(1, lateBonus);
    if (upgrade.rarity === 'epic') return RARITY_WEIGHT.epic * Math.max(1, lateBonus * 0.85);
    return RARITY_WEIGHT[upgrade.rarity] || 1;
  }

  function generateUpgradeChoices(state) {
    const available = acd.UPGRADES.filter(upgrade => (state.upgrades[upgrade.id] || 0) < upgrade.max);
    const choices = [];
    while (available.length > 0 && choices.length < 3) {
      const picked = state.rng.weighted(available, upgrade => rarityWeight(upgrade, state.level));
      choices.push(picked);
      available.splice(available.indexOf(picked), 1);
    }
    return choices;
  }

  function addTags(state, upgrade) {
    upgrade.tags.forEach(tag => {
      state.buildTags[tag] = (state.buildTags[tag] || 0) + 1;
    });
  }

  function applyUpgrade(state, upgradeOrId) {
    const upgrade = typeof upgradeOrId === 'string'
      ? acd.UPGRADES.find(item => item.id === upgradeOrId)
      : upgradeOrId;
    if (!upgrade) return false;

    const count = state.upgrades[upgrade.id] || 0;
    if (count >= upgrade.max) return false;
    state.upgrades[upgrade.id] = count + 1;
    state.upgradeCount += 1;
    addTags(state, upgrade);

    const tower = state.tower;
    switch (upgrade.id) {
      case 'runeBarrel':
        tower.fireRate *= 1.22;
        break;
      case 'starforgedLens':
        tower.damage *= 1.18;
        tower.range += 28;
        tower.projectileSpeed += 34;
        break;
      case 'magnetChoir':
        tower.xpGain *= 1.12;
        tower.magnetRadius += 54;
        tower.magnetSpeed += 30;
        break;
      case 'aegisReformation':
        tower.maxShield += 18;
        tower.shield = Math.min(tower.maxShield, tower.shield + 18);
        tower.regen += 0.15;
        break;
      case 'twinGlyphs':
        tower.projectiles += 1;
        tower.damage *= 0.94;
        break;
      case 'astralPiercing':
        tower.pierce += 1;
        tower.range += 18;
        break;
      case 'thunderSigil':
        tower.chainChance += 0.11;
        tower.critChance += 0.025;
        break;
      case 'gravityHex':
        tower.slowAura = Math.min(0.58, tower.slowAura + 0.1);
        tower.auraRadius = Math.max(tower.auraRadius, 150 + state.upgrades[upgrade.id] * 24);
        break;
      case 'familiarCircuit':
        tower.droneCount += 1;
        tower.droneDamage += 3;
        break;
      case 'starfirePayload':
        tower.explosionRadius += 34;
        tower.damage *= 1.06;
        break;
      case 'astralFragmentation':
        tower.splitChance += 0.13;
        tower.projectileSpeed += 20;
        break;
      case 'closeRangeSun':
        tower.auraRadius = Math.max(tower.auraRadius, 190 + state.upgrades[upgrade.id] * 26);
        tower.auraDamage += 4.5;
        break;
      case 'seraphicCapacitors':
        tower.maxHp += 18;
        tower.hp = Math.min(tower.maxHp, tower.hp + 18);
        tower.maxShield += 16;
        tower.shield += 16;
        tower.regen += 0.25;
        break;
      case 'judgementBeam':
        tower.beamEvery = tower.beamEvery ? Math.max(5, tower.beamEvery - 2) : 10;
        tower.damage *= 1.16;
        break;
      case 'stormCrown':
        tower.chainChance += 0.18;
        tower.droneDamage += 7;
        tower.droneCount += state.upgrades[upgrade.id] === 1 ? 1 : 0;
        break;
      case 'voidDividend':
        tower.damagePerKill += 0.018;
        tower.xpGain *= 1.16;
        break;
      default:
        break;
    }

    acd.pushLog(state, `${upgrade.name} installed.`);
    return true;
  }

  function chooseUpgrade(state, upgradeOrId) {
    if (state.mode !== 'levelUp') return false;
    if (!applyUpgrade(state, upgradeOrId)) return false;
    state.pendingUpgrades = [];
    state.mode = 'playing';
    return true;
  }

  function deriveBuildTitle(state) {
    const tags = state.buildTags || {};
    const entries = Object.keys(tags).map(key => [key, tags[key]]).sort((a, b) => b[1] - a[1]);
    const first = entries[0] ? entries[0][0] : 'core';
    const second = entries[1] ? entries[1][0] : '';
    const titles = {
      plasma: 'Arcane Gatling Core',
      gatling: 'Plasma Choir Engine',
      storm: 'Storm-Forged Spire',
      starfire: 'Starfire Cataclysm Core',
      beam: 'Judgement Lens Citadel',
      drone: 'Orbital Rune Machine',
      fortress: 'The Last Neon Fortress',
      engine: 'Void Dividend Reactor',
      blender: 'Close-Range Arcane Sun',
      sniper: 'Death-Beam Observatory',
      core: 'Unshaped Core'
    };
    if (first === 'storm' && second === 'drone') return 'Thunder Familiar Crown';
    if (first === 'fortress' && second === 'blender') return 'Burning Aegis Fortress';
    if (first === 'engine' && second === 'plasma') return 'Greedy Plasma Saint';
    return titles[first] || 'Doomed Crystal Engine';
  }

  acd.generateUpgradeChoices = generateUpgradeChoices;
  acd.applyUpgrade = applyUpgrade;
  acd.chooseUpgrade = chooseUpgrade;
  acd.deriveBuildTitle = deriveBuildTitle;
})(typeof window !== 'undefined' ? window : globalThis);
