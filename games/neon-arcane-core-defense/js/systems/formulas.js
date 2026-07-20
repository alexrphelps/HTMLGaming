(function installNeonArcaneCoreDefenseFormulas(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function formatNumber(value, digits) {
    if (!Number.isFinite(value)) return '0';
    return Number(value).toFixed(digits || 0).replace(/\.0+$/, '');
  }

  function mineDamage(state) {
    const tower = state.tower;
    return tower.damage * (1.5 + tower.mineLayer * 0.2);
  }

  function mineCount(state) {
    const tower = state.tower;
    return Math.max(1, Math.round(tower.mineLayer)) + (tower.turretModes.mines === 'clusterMines' ? 1 : 0);
  }

  function mineCooldown(state) {
    const tower = state.tower;
    return Math.max(1.05, 4.2 - tower.mineLayer * 0.2 - (tower.turretModes.mines === 'clusterMines' ? 0.55 : 0));
  }

  function sniperDamage(state) {
    const tower = state.tower;
    return tower.damage * (7 + tower.sniper * 2) * (tower.turretModes.sniper === 'oracleSniper' ? 1.18 : 1);
  }

  function chakramRicochet(state) {
    const tower = state.tower;
    return Math.min(9, 2 + Math.floor(tower.chakram) + (tower.turretModes.chakram === 'crescentChakram' ? 2 : 0));
  }

  function chakramLife(state) {
    const tower = state.tower;
    if (tower.turretModes.chakram === 'crescentChakram') return 4.6;
    return acd.hasEvolution(state, 'chakram', 'blackMoon') ? 4 : 3;
  }

  function bladeCount(state) {
    const tower = state.tower;
    return Math.max(1, 1 + Math.floor(Math.max(0, tower.blades - 1) * 0.85) + (tower.turretModes.blades === 'razorHalo' ? 1 : 0));
  }

  function bladeOrbitRadius(state) {
    const tower = state.tower;
    return 150 + Math.min(52, tower.blades * 8) + (tower.turretModes.blades === 'razorHalo' ? 28 : 0);
  }

  function bladeHitRadius(state) {
    const tower = state.tower;
    return 17 + Math.min(9, tower.blades * 1.6) + (tower.turretModes.blades === 'razorHalo' ? 3 : 0);
  }

  function bladeDamage(state) {
    const tower = state.tower;
    return tower.damage * (0.64 + tower.blades * 0.2) * (tower.turretModes.blades === 'razorHalo' ? 1.12 : 1);
  }

  function mortarDamage(state) {
    const tower = state.tower;
    return tower.damage * (1.05 + tower.mortar * 0.28);
  }

  function mortarRadius(state) {
    const tower = state.tower;
    return tower.explosiveRadius + (tower.turretModes.mortar === 'nebulaMortar' ? 36 : 22);
  }

  function burstOdinDamage(state) {
    const tower = state.tower;
    return tower.damage * (0.48 + tower.burstOdin * 0.12);
  }

  function burstOdinCount(state) {
    const tower = state.tower;
    return Math.max(3, Math.min(6, Math.round(tower.burstOdinProjectiles || 3)));
  }

  function burstOdinCooldown(state) {
    const tower = state.tower;
    const modeBonus = tower.turretModes.burstOdin === 'odinOverdrive' ? 0.34 : 0;
    return Math.max(0.65, 2.05 - tower.burstOdin * 0.11 - modeBonus);
  }

  function nebulaDamage(state) {
    const tower = state.tower;
    return (tower.nebulaDps || 0) + tower.damage * (0.18 + tower.nebulaCloud * 0.04);
  }

  function nebulaRadius(state) {
    const tower = state.tower;
    return (tower.nebulaRadius || 72) + (tower.turretModes.nebulaCloud === 'nebulaBloom' ? 24 : 0);
  }

  function nebulaCooldown(state) {
    const tower = state.tower;
    return Math.max(1.25, 4.8 - tower.nebulaCloud * 0.34 - (tower.turretModes.nebulaCloud === 'nebulaBloom' ? 0.35 : 0));
  }

  function nPulseDamage(state) {
    const tower = state.tower;
    return tower.damage * (1.05 + tower.nPulse * 0.18);
  }

  function nPulseRadius(state) {
    const tower = state.tower;
    return tower.explosiveRadius + 18 + (tower.turretModes.nPulse === 'pulseArray' ? 12 : 0);
  }

  function nPulseCount(state) {
    const tower = state.tower;
    return Math.max(1, Math.round(tower.nPulseCount || 1));
  }

  function nPulseCooldown(state) {
    const tower = state.tower;
    return Math.max(0.95, 3.35 - tower.nPulse * 0.18 - (tower.turretModes.nPulse === 'pulseArray' ? 0.42 : 0));
  }

  function cameraProgressionTargets(state) {
    if (!state) return { progress: 0, zoom: 1, enemyVisualScale: 1 };

    const timeProgress = acd.clamp((state.time - 72) / 118, 0, 1);
    const levelProgress = acd.clamp(((state.tower && state.tower.level) || 1) - 5, 0, 14) / 14;
    const threatProgress = acd.clamp(((state.threat || 1) - 4) / 12, 0, 1);
    const progress = Math.max(timeProgress, levelProgress, threatProgress);

    return {
      progress,
      zoom: 1 - progress * 0.26,
      enemyVisualScale: 1 + progress * 0.18
    };
  }

  function updateCameraProgression(state, dt) {
    if (!state) return null;
    const targets = cameraProgressionTargets(state);
    if (!state.camera) {
      state.camera = {
        zoom: targets.zoom,
        targetZoom: targets.zoom,
        enemyVisualScale: targets.enemyVisualScale,
        targetEnemyVisualScale: targets.enemyVisualScale,
        progression: targets.progress
      };
      return state.camera;
    }

    const ease = dt === undefined ? 1 : acd.clamp(dt * 1.8, 0, 1);
    state.camera.targetZoom = targets.zoom;
    state.camera.targetEnemyVisualScale = targets.enemyVisualScale;
    state.camera.progression = targets.progress;
    state.camera.zoom += (targets.zoom - state.camera.zoom) * ease;
    state.camera.enemyVisualScale += (targets.enemyVisualScale - state.camera.enemyVisualScale) * ease;
    return state.camera;
  }

  function openingDifficultyRamp(state) {
    if (!state) return 1;
    return acd.clamp((state.time - acd.OPENING.invulnerableSeconds) / 30, 0, 1);
  }

  function openingProtectionState(state) {
    if (!state) return 'none';
    if (state.time < acd.OPENING.invulnerableSeconds) return 'invulnerable';
    if (state.time < acd.OPENING.protectedSeconds) return 'protected';
    return 'none';
  }

  function pressureDisplay(state) {
    const pressure = state.pressure || 0;
    const openingState = openingProtectionState(state);

    if (openingState === 'invulnerable') {
      return { label: 'AEGIS', color: acd.PALETTE.player.blue };
    }
    if (openingState === 'protected') {
      return {
        label: pressure < 12 ? 'TRAINING' : 'AEGIS READY',
        color: pressure < 12 ? acd.PALETTE.player.green : acd.PALETTE.player.blue
      };
    }
    return {
      label: pressure < 4 ? 'LOW' : pressure < 11 ? 'RISING' : pressure < 20 ? 'HIGH' : 'CRITICAL',
      color: pressure < 4 ? acd.PALETTE.player.green : pressure < 11 ? acd.PALETTE.enemy.amber : acd.PALETTE.enemy.red
    };
  }

  function buildPressureScale(state) {
    if (!state || !state.tower || !state.weaponFamilies) return 1;

    const ownedFamilies = Object.values(state.weaponFamilies).filter(family => family.owned);
    const totalFamilyRank = ownedFamilies.reduce((sum, family) => sum + (family.level || 0), 0);
    const talentRanks = Object.values(state.weaponTalents || {}).reduce((sum, familyTalents) => (
      sum + Object.values(familyTalents).reduce((familySum, rank) => familySum + rank, 0)
    ), 0);
    const relicCount = (state.tower.relics || []).length;
    const timeGate = acd.clamp(((state.time || 0) - 118) / 92, 0, 1);
    const powerScore = Math.max(0, totalFamilyRank - 7) * 0.012
      + Math.max(0, ownedFamilies.length - 3) * 0.04
      + Math.max(0, talentRanks - 7) * 0.007
      + relicCount * 0.025
      + Math.max(0, state.tower.damage - 20) * 0.002;

    return 1 + Math.min(0.28, powerScore) * timeGate;
  }

  function familyOutputStats(state, familyId) {
    const tower = state.tower;
    const mode = tower.turretModes && tower.turretModes[familyId];
    const modeSuffix = mode ? ` / ${acd.TURRET_MODES[mode] ? acd.TURRET_MODES[mode].name : mode}` : '';
    const handler = acd.WEAPON_HANDLERS && acd.WEAPON_HANDLERS[familyId];

    if (handler && handler.getOutputStats) {
      return handler.getOutputStats(state, { formatNumber, modeSuffix });
    }

    return 'Dormant';
  }

  acd.formatNumber = formatNumber;
  acd.mineDamage = mineDamage;
  acd.mineCount = mineCount;
  acd.mineCooldown = mineCooldown;
  acd.sniperDamage = sniperDamage;
  acd.chakramRicochet = chakramRicochet;
  acd.chakramLife = chakramLife;
  acd.bladeCount = bladeCount;
  acd.bladeOrbitRadius = bladeOrbitRadius;
  acd.bladeHitRadius = bladeHitRadius;
  acd.bladeDamage = bladeDamage;
  acd.mortarDamage = mortarDamage;
  acd.mortarRadius = mortarRadius;
  acd.burstOdinDamage = burstOdinDamage;
  acd.burstOdinCount = burstOdinCount;
  acd.burstOdinCooldown = burstOdinCooldown;
  acd.nebulaDamage = nebulaDamage;
  acd.nebulaRadius = nebulaRadius;
  acd.nebulaCooldown = nebulaCooldown;
  acd.nPulseDamage = nPulseDamage;
  acd.nPulseRadius = nPulseRadius;
  acd.nPulseCount = nPulseCount;
  acd.nPulseCooldown = nPulseCooldown;
  acd.cameraProgressionTargets = cameraProgressionTargets;
  acd.updateCameraProgression = updateCameraProgression;
  acd.openingDifficultyRamp = openingDifficultyRamp;
  acd.openingProtectionState = openingProtectionState;
  acd.pressureDisplay = pressureDisplay;
  acd.buildPressureScale = buildPressureScale;
  acd.familyOutputStats = familyOutputStats;
})(typeof window !== 'undefined' ? window : globalThis);
