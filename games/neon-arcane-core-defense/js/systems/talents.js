(function installNeonArcaneCoreDefenseTalents(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;
  const costCurve = [3, 5, 8, 12];
  const infiniteCost = 15;
  const infiniteCostStep = 5;

  const statLabels = {
    aegisLance: 'aegis lance',
    bladeBurn: 'burn DPS',
    bladeSlow: 'blade slow',
    blades: 'blade mass',
    burstOdin: 'Burst Odin charge',
    chain: 'chain jumps',
    chakram: 'chakram power',
    critChance: 'crit chance',
    damage: 'damage',
    droneCount: 'drone count',
    explosiveRadius: 'blast radius',
    fireRate: 'fire rate',
    flameRing: 'aura power',
    laser: 'beam DPS',
    mineLayer: 'mine control',
    mortar: 'mortar control',
    nebulaDps: 'nebula DPS',
    nebulaRadius: 'nebula radius',
    nPulse: 'N-Pulse charge',
    nPulseCount: 'pulse mines',
    projectiles: 'projectiles',
    range: 'range',
    maxShield: 'shield capacity',
    shield: 'shield',
    slowField: 'slow strength',
    sniper: 'sniper control'
  };

  function formatAmount(value) {
    if (!Number.isFinite(value)) return '0';
    return Number(value).toFixed(Math.abs(value) < 1 ? 2 : 1).replace(/\.0+$/, '').replace(/0$/, '').replace(/\.$/, '');
  }

  function statLabel(stat) {
    return statLabels[stat] || stat;
  }

  function defaultStatLine(talent, rank) {
    const amount = rank > talent.maxRank ? talent.infinite.amount : talent.amount;
    if (talent.format === 'x') return `x${formatAmount(1 + amount)} ${statLabel(talent.stat)}`;
    return `+${formatAmount(amount)} ${statLabel(talent.stat)}`;
  }

  function applyFlatGain(talent, state, familyId, rank, amount) {
    if (acd.addTowerStat) {
      acd.addTowerStat(state, talent.stat, amount);
    } else {
      state.tower[talent.stat] = (state.tower[talent.stat] || 0) + amount;
    }
    acd.levelFamily(state, familyId, rank === 1 ? 0.65 : 0.45);
  }

  function branch(id, name, desc, stat, amount, options) {
    const settings = options || {};
    const result = {
      id,
      name,
      desc,
      stat,
      amount,
      maxRank: 4,
      format: settings.format || '+',
      statLine: settings.statLine || ((state, familyId, rank) => defaultStatLine(result, rank)),
      apply: settings.apply || ((state, familyId, rank) => applyFlatGain(result, state, familyId, rank, amount)),
      infinite: Object.assign({
        cost: infiniteCost,
        costStep: infiniteCostStep,
        amount: amount * 0.4,
        statLine: null,
        apply: null
      }, settings.infinite || {})
    };

    result.infinite.statLine = result.infinite.statLine || ((state, familyId, rank) => defaultStatLine(result, rank));
    result.infinite.apply = result.infinite.apply || ((state, familyId, rank) => applyFlatGain(result, state, familyId, rank, result.infinite.amount));
    return result;
  }

  acd.WEAPON_TALENT_TREES = {
    railgun: {
      family: 'railgun',
      branches: [
        branch('fireRate', 'Fire Rate', 'Railgun shots cycle faster.', 'fireRate', 0.11, {
          format: 'x',
          infinite: {
            amount: 0.04,
            statLine: () => 'x1.04 fire rate',
            apply(state, familyId) {
              state.tower.fireRate *= 1.04;
              acd.levelFamily(state, familyId, 0.32);
            }
          },
          apply(state, familyId) {
            state.tower.fireRate *= 1.11;
            acd.levelFamily(state, familyId, 0.5);
          }
        }),
        branch('damage', 'Damage', 'Railgun shots hit harder.', 'damage', 4),
        branch('projectiles', 'Rail Impact', 'Railgun keeps one projectile while impact force increases.', 'damage', 2, {
          statLine: (state, familyId, rank) => rank === 2 || rank === 4 ? '+0.12 explosive force' : '+2 damage',
          infinite: {
            amount: 1.2,
            statLine: () => '+1.2 damage',
            apply(state, familyId, rank) {
              state.tower.damage += 1.2;
              acd.levelFamily(state, familyId, 0.35);
            }
          },
          apply(state, familyId, rank) {
            if (rank === 2 || rank === 4) {
              state.tower.explosive = Math.max(state.tower.explosive, 0.22 + rank * 0.02);
            } else {
              state.tower.damage += 2;
            }
            acd.levelFamily(state, familyId, 0.55);
          }
        })
      ]
    },
    laser: {
      family: 'laser',
      branches: [
        branch('focus', 'Focus', 'Beam damage rises.', 'laser', 2.6),
        branch('range', 'Reach', 'Targeting range expands.', 'range', 18),
        branch('splitter', 'Prism Heat', 'Beam intensity and critical pressure rise.', 'critChance', 0.018, {
          statLine: () => '+1.15 beam DPS, +1.8% crit',
          infinite: {
            amount: 0.45,
            statLine: () => '+0.45 beam DPS, +0.7% crit',
            apply(state, familyId) {
              state.tower.laser += 0.45;
              state.tower.critChance = Math.min(0.82, state.tower.critChance + 0.007);
              acd.levelFamily(state, familyId, 0.3);
            }
          },
          apply(state, familyId) {
            state.tower.laser += 1.15;
            state.tower.critChance = Math.min(0.82, state.tower.critChance + 0.018);
            acd.levelFamily(state, familyId, 0.45);
          }
        })
      ]
    },
    drones: {
      family: 'drones',
      branches: [
        branch('fireRate', 'Fire Rate', 'Drone fire control cycles faster.', 'fireRate', 0.08, {
          format: 'x',
          infinite: {
            amount: 0.03,
            statLine: () => 'x1.03 fire rate',
            apply(state, familyId) {
              state.tower.fireRate *= 1.03;
              acd.levelFamily(state, familyId, 0.3);
            }
          },
          apply(state, familyId) {
            state.tower.fireRate *= 1.08;
            acd.levelFamily(state, familyId, 0.45);
          }
        }),
        branch('damage', 'Damage', 'Drone bolts hit harder.', 'damage', 2.8),
        branch('count', 'Drone Count', 'Add familiar drones at ranks two and four.', 'droneCount', 1, {
          statLine: (state, familyId, rank) => rank === 2 || rank === 4 ? '+1 drone' : '+2 drone damage',
          infinite: {
            amount: 1,
            statLine: () => '+1 drone',
            apply(state, familyId) {
              state.tower.droneCount += 1;
              acd.syncDrones(state);
              acd.levelFamily(state, familyId, 0.35);
            }
          },
          apply(state, familyId, rank) {
            if (rank === 2 || rank === 4) {
              state.tower.droneCount += 1;
              acd.syncDrones(state);
            } else {
              state.tower.damage += 2;
            }
            acd.levelFamily(state, familyId, 0.55);
          }
        })
      ]
    },
    mines: {
      family: 'mines',
      branches: [
        branch('cooldown', 'Deployment', 'Mines deploy faster by raising layer control.', 'mineLayer', 0.45),
        branch('damage', 'Blast Power', 'Mine explosions hit harder.', 'damage', 2.6),
        branch('radius', 'Blast Radius', 'Mine and mortar explosions widen.', 'explosiveRadius', 6)
      ]
    },
    aura: {
      family: 'aura',
      branches: [
        branch('power', 'Ring Power', 'Aura damage increases.', 'flameRing', 2.6),
        branch('slow', 'Gravity Frost', 'Enemy slow strength rises.', 'slowField', 0.055, {
          infinite: {
            amount: 0.02,
            statLine: () => '+2% slow strength',
            apply(state, familyId) {
              state.tower.slowField = Math.min(0.78, state.tower.slowField + 0.02);
              acd.levelFamily(state, familyId, 0.28);
            }
          },
          apply(state, familyId) {
            state.tower.slowField = Math.min(0.78, state.tower.slowField + 0.055);
            acd.levelFamily(state, familyId, 0.45);
          }
        }),
        branch('radius', 'Perimeter', 'Aura reach and tower range expand.', 'range', 16)
      ]
    },
    sniper: {
      family: 'sniper',
      branches: [
        branch('cooldown', 'Star Cycle', 'Sniper rank improves shot cadence.', 'sniper', 0.38),
        branch('damage', 'Star Damage', 'Core damage improves sniper beams.', 'damage', 3.3),
        branch('crit', 'Oracle Crit', 'Critical chance improves.', 'critChance', 0.028, {
          statLine: () => '+2.8% crit chance',
          infinite: {
            amount: 0.01,
            statLine: () => '+1% crit chance',
            apply(state, familyId) {
              state.tower.critChance = Math.min(0.82, state.tower.critChance + 0.01);
              acd.levelFamily(state, familyId, 0.28);
            }
          },
          apply(state, familyId) {
            state.tower.critChance = Math.min(0.82, state.tower.critChance + 0.028);
            acd.levelFamily(state, familyId, 0.45);
          }
        })
      ]
    },
    storm: {
      family: 'storm',
      branches: [
        branch('jumps', 'Chain Jumps', 'Storm arcs hit more targets.', 'chain', 1),
        branch('damage', 'Arc Power', 'Base damage improves storm arcs.', 'damage', 2.4),
        branch('range', 'Conduction', 'Storm and tower range improve.', 'range', 20)
      ]
    },
    burstOdin: {
      family: 'burstOdin',
      branches: [
        branch('damage', 'Volley Damage', 'Burst Odin projectiles hit harder.', 'burstOdin', 0.62),
        branch('fireRate', 'Volley Cadence', 'Burst Odin reloads faster.', 'burstOdin', 0.35),
        branch('range', 'Odin Sights', 'Burst Odin targeting range expands.', 'range', 18)
      ]
    },
    nebulaCloud: {
      family: 'nebulaCloud',
      branches: [
        branch('radius', 'Vapor Radius', 'Nebula Cloud area expands.', 'nebulaRadius', 9),
        branch('dps', 'Burning Gas', 'Nebula Cloud damage over time increases.', 'nebulaDps', 1.8),
        branch('fireRate', 'Cloud Cycle', 'Nebula Cloud fires more often.', 'nebulaCloud', 0.38)
      ]
    },
    nPulse: {
      family: 'nPulse',
      branches: [
        branch('radius', 'Pulse Radius', 'N-Pulse explosions expand.', 'explosiveRadius', 7),
        branch('fireRate', 'Throw Cycle', 'N-Pulse launches mines more often.', 'nPulse', 0.36),
        branch('count', 'Mine Count', 'N-Pulse adds thrown mines at ranks two and four.', 'nPulseCount', 1, {
          statLine: (state, familyId, rank) => rank === 2 || rank === 4 ? '+1 thrown mine' : '+0.4 N-Pulse charge',
          infinite: {
            amount: 1,
            statLine: () => '+1 thrown mine',
            apply(state, familyId) {
              state.tower.nPulseCount += 1;
              acd.levelFamily(state, familyId, 0.35);
            }
          },
          apply(state, familyId, rank) {
            if (rank === 2 || rank === 4) {
              state.tower.nPulseCount += 1;
            } else {
              state.tower.nPulse += 0.4;
            }
            acd.levelFamily(state, familyId, 0.55);
          }
        })
      ]
    },
    chakram: {
      family: 'chakram',
      branches: [
        branch('count', 'Disc Mass', 'Chakram power increases.', 'chakram', 0.55),
        branch('damage', 'Edge Damage', 'Core damage improves chakram hits.', 'damage', 2.8),
        branch('ricochet', 'Ricochet Path', 'Ricochet pressure rises through chakram rank.', 'chakram', 0.35)
      ]
    },
    blades: {
      family: 'blades',
      branches: [
        branch('count', 'Blade Count', 'Blade mass and count increase.', 'blades', 0.55),
        branch('damage', 'Edge Damage', 'Core damage improves blade cuts.', 'damage', 2.5),
        branch('control', 'Control', 'Blades gain slow and burn pressure.', 'bladeSlow', 0.04, {
          statLine: () => '+4% slow, +0.7 burn DPS',
          infinite: {
            amount: 0.015,
            statLine: () => '+1.5% slow, +0.25 burn DPS',
            apply(state, familyId) {
              state.tower.bladeSlow = Math.min(0.72, state.tower.bladeSlow + 0.015);
              state.tower.bladeBurn += 0.25;
              acd.levelFamily(state, familyId, 0.28);
            }
          },
          apply(state, familyId) {
            state.tower.bladeSlow = Math.min(0.72, state.tower.bladeSlow + 0.04);
            state.tower.bladeBurn += 0.7;
            acd.levelFamily(state, familyId, 0.45);
          }
        })
      ]
    },
    mortar: {
      family: 'mortar',
      branches: [
        branch('cooldown', 'Reload', 'Mortar control improves reload cadence.', 'mortar', 0.48),
        branch('damage', 'Shell Power', 'Mortar and core damage increase.', 'damage', 3.1),
        branch('radius', 'Crater Radius', 'Explosion radius expands.', 'explosiveRadius', 8)
      ]
    },
    aegis: {
      family: 'aegis',
      branches: [
        branch('cycle', 'Lance Cycle', 'Aegis lance output improves.', 'aegisLance', 0.45),
        branch('shield', 'Shield Matrix', 'Shield capacity and current shield increase.', 'maxShield', 18, {
          apply(state, familyId, rank) {
            acd.improveShield(state, 18, 18, 0);
            acd.levelFamily(state, familyId, rank === 1 ? 0.65 : 0.45);
          },
          infinite: {
            amount: 7.2,
            statLine: () => '+7.2 shield capacity',
            apply(state, familyId, rank) {
              acd.improveShield(state, 7.2, 7.2, 0);
              acd.levelFamily(state, familyId, 0.28);
            }
          }
        }),
        branch('damage', 'Counterfire', 'Core damage improves shield-fed shots.', 'damage', 2.7)
      ]
    }
  };

  function ensureTalentState(state, familyId) {
    if (!state.weaponTalents) state.weaponTalents = {};
    if (!state.weaponTalents[familyId]) state.weaponTalents[familyId] = {};
    return state.weaponTalents[familyId];
  }

  function getUnlockedTalentFamilies(state) {
    if (!state || !state.weaponFamilies) return [];
    return Object.keys(acd.WEAPON_FAMILIES).filter(familyId => acd.hasFamily(state, familyId));
  }

  function getTalentTree(state, familyId) {
    if (!state || !acd.WEAPON_TALENT_TREES[familyId] || !acd.hasFamily(state, familyId)) return null;
    return acd.WEAPON_TALENT_TREES[familyId];
  }

  function talentRank(state, familyId, branchId) {
    const familyTalents = ensureTalentState(state, familyId);
    return familyTalents[branchId] || 0;
  }

  function talentCost(familyId, branchId, nextRank) {
    const tree = acd.WEAPON_TALENT_TREES[familyId];
    if (!tree) return Infinity;
    const talent = tree.branches.find(item => item.id === branchId);
    if (!talent) return Infinity;
    if (nextRank > talent.maxRank) {
      if (!talent.infinite) return Infinity;
      return talent.infinite.cost + Math.max(0, nextRank - talent.maxRank - 1) * (talent.infinite.costStep || 0);
    }
    return costCurve[Math.max(0, Math.min(costCurve.length - 1, nextRank - 1))];
  }

  function talentStatLine(state, familyId, branchId, rank) {
    const tree = getTalentTree(state, familyId) || acd.WEAPON_TALENT_TREES[familyId];
    if (!tree) return '';
    const talent = tree.branches.find(item => item.id === branchId);
    if (!talent) return '';
    if (rank > talent.maxRank) return talent.infinite.statLine(state, familyId, rank);
    return talent.statLine(state, familyId, rank);
  }

  function canPurchaseTalent(state, familyId, branchId) {
    const tree = getTalentTree(state, familyId);
    if (!tree || state.mode !== 'levelUp') return false;
    const talent = tree.branches.find(item => item.id === branchId);
    if (!talent) return false;
    const nextRank = talentRank(state, familyId, branchId) + 1;
    if (nextRank > talent.maxRank && !talent.infinite) return false;
    return (state.tower.arcaneShards || 0) >= talentCost(familyId, branchId, nextRank);
  }

  function purchaseTalent(state, familyId, branchId) {
    if (!canPurchaseTalent(state, familyId, branchId)) return false;
    const tree = acd.WEAPON_TALENT_TREES[familyId];
    const talent = tree.branches.find(item => item.id === branchId);
    const nextRank = talentRank(state, familyId, branchId) + 1;
    const previousFireRate = state.tower.fireRate;
    state.tower.arcaneShards -= talentCost(familyId, branchId, nextRank);
    ensureTalentState(state, familyId)[branchId] = nextRank;
    if (nextRank > talent.maxRank) {
      talent.infinite.apply(state, familyId, nextRank);
    } else {
      talent.apply(state, familyId, nextRank);
    }
    if ((state.tower.fireRate !== previousFireRate || branchId === 'fireRate') && acd.clampRailgunFireTimer) {
      acd.clampRailgunFireTimer(state);
    }
    state.activeTalentFamily = familyId;
    const rankLabel = nextRank > talent.maxRank ? `Inf ${nextRank - talent.maxRank}` : `R${nextRank}`;
    acd.addFloatText(state, state.center.x, state.center.y - 122, `${talent.name} ${rankLabel}`, acd.PALETTE.player.teal, 15);
    acd.burst(state, state.center.x, state.center.y, 18, acd.PALETTE.player.teal, 1.1);
    return true;
  }

  function maybeDropArcaneShards(state, enemy) {
    if (!state || !enemy) return 0;
    const config = acd.ENEMY_TYPES[enemy.type] || {};
    const base = config.shards || 0;
    const chance = Math.max(0, Math.min(1, config.shardChance || 0));
    if (base <= 0) return 0;

    const pity = state.tower.shardPity || 0;
    const firstTalentHelp = (state.tower.arcaneShards || 0) < costCurve[0] && state.tower.level <= 4 ? 0.08 : 0;
    const effectiveChance = Math.min(0.92, chance + pity * 0.055 + firstTalentHelp);
    const guaranteed = pity >= 9;
    if (!guaranteed && state.rng.random() > effectiveChance) {
      state.tower.shardPity = pity + 1;
      return 0;
    }

    const threatScale = 1 + Math.max(0, (state.threat || 1) - 1) * 0.14;
    const eliteScale = enemy.elite ? 1.55 : 1;
    const bossScale = config.boss ? 1.35 : 1;
    const amount = Math.max(1, Math.round(base * threatScale * eliteScale * bossScale));
    state.tower.shardPity = 0;
    if (acd.dropShardOrbs) {
      acd.dropShardOrbs(state, enemy.x, enemy.y, amount);
    } else {
      state.tower.arcaneShards = (state.tower.arcaneShards || 0) + amount;
    }
    acd.addFloatText(state, enemy.x, enemy.y - enemy.radius - 24, `+${amount} SHARDS`, acd.PALETTE.player.teal, 12);
    return amount;
  }

  acd.getUnlockedTalentFamilies = getUnlockedTalentFamilies;
  acd.getTalentTree = getTalentTree;
  acd.talentRank = talentRank;
  acd.talentCost = talentCost;
  acd.talentStatLine = talentStatLine;
  acd.canPurchaseTalent = canPurchaseTalent;
  acd.purchaseTalent = purchaseTalent;
  acd.maybeDropArcaneShards = maybeDropArcaneShards;
})(typeof window !== 'undefined' ? window : globalThis);
