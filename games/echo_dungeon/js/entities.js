(function(window) {
    'use strict';

    const ns = window.EchoDungeon;

    function applyLootEffect(state, kind) {
        switch (kind) {
            case ns.LOOT_TYPES.TUNING_FORK:
                state.decoys += 1;
                ns.pushMessage(state, 'Tuning Fork gained. Press F to throw a false sound.', 'loot');
                break;
            case ns.LOOT_TYPES.SOFTSOLES:
                state.upgrades.softsoles = true;
                ns.pushMessage(state, 'Softsoles muffle rushed footsteps.', 'loot');
                break;
            case ns.LOOT_TYPES.SPLIT_ECHO:
                state.upgrades.splitEcho = true;
                ns.pushMessage(state, 'Split Echo bends loud pulses around corners.', 'loot');
                break;
            case ns.LOOT_TYPES.BONE_CHARM:
                state.upgrades.boneCharm = true;
                ns.pushMessage(state, 'Bone Charm reveals sealed cracks, but the Hunt lingers.', 'loot');
                break;
            case ns.LOOT_TYPES.HEART:
                state.player.health = Math.min(state.player.maxHealth, state.player.health + 2);
                ns.pushMessage(state, 'A warm heartstone restores you.', 'loot');
                break;
            default:
                break;
        }
    }

    function damagePlayer(state, amount, reason) {
        if (state.player.damageCooldown > 0 || state.mode !== 'playing') return false;
        state.player.health = Math.max(0, state.player.health - amount);
        state.player.damageCooldown = ns.CONFIG.player.damageGrace;
        ns.pushMessage(state, reason, 'danger');
        if (state.player.health <= 0) {
            state.mode = 'lost';
            state.statusText = 'The dark learned your shape.';
        }
        return true;
    }

    function triggerTrap(state, dungeon, tile) {
        if (!tile.trap || !tile.trap.armed) return null;
        tile.trap.armed = false;
        tile.trap.revealedUntil = state.time + 2.4;
        if (tile.trap.kind === ns.TRAP_TYPES.SPIKES) {
            damagePlayer(state, 1, 'Spikes snap shut in the dark.');
        } else if (tile.trap.kind === ns.TRAP_TYPES.BELL) {
            state.hunt = Math.min(ns.CONFIG.hunt.max, state.hunt + 22);
            ns.attractEnemies(state, dungeon, { x: state.player.x, y: state.player.y }, 13, 7);
            ns.pushMessage(state, 'A bell wire screams through the halls.', 'danger');
        } else if (tile.trap.kind === ns.TRAP_TYPES.MINE) {
            damagePlayer(state, 1, 'An echo mine bursts underfoot.');
            ns.emitPulse(state, dungeon, 'clap', {
                origin: { x: state.player.x, y: state.player.y },
                range: 5,
                noise: 8,
                hunt: 12,
                free: true,
                silentMessage: true
            });
        }
        return tile.trap.kind;
    }

    function resolveArrival(state, dungeon, x, y) {
        const tile = dungeon.getTile(x, y);
        if (!tile) return null;

        const result = { kind: 'floor' };
        if (tile.key) {
            tile.key = false;
            tile.memory = true;
            state.keys++;
            result.kind = 'key';
            ns.pushMessage(state, `Resonance Key ${state.keys}/${state.targetKeys} hums in your hand.`, 'loot');
        }

        if (tile.loot && !tile.loot.taken) {
            tile.loot.taken = true;
            result.kind = 'loot';
            result.loot = tile.loot.kind;
            applyLootEffect(state, tile.loot.kind);
        }

        if (tile.trap && tile.trap.armed) {
            result.trap = triggerTrap(state, dungeon, tile);
        }

        if (tile.type === ns.TILE_TYPES.GATE) {
            if (state.keys >= state.targetKeys) {
                state.mode = 'won';
                state.statusText = 'The Echo Gate opens without a sound.';
                ns.pushMessage(state, 'You descend beyond the listening dark.', 'loot');
                result.kind = 'won';
            } else {
                ns.pushMessage(state, `The Echo Gate needs ${state.targetKeys - state.keys} more key(s).`, 'hint');
                result.kind = 'gate';
            }
        }

        return result;
    }

    function chooseEnemyTarget(state, enemy) {
        if (state.hunt >= ns.CONFIG.hunt.dangerThreshold) {
            return { x: state.player.x, y: state.player.y };
        }
        if (enemy.target && enemy.target.ttl > 0) return enemy.target;
        if (state.lastSound && state.lastSound.ttl > 0) {
            const def = ns.CONFIG.enemies[enemy.kind];
            if (ns.distance(enemy, state.lastSound) <= def.sense + state.lastSound.noise) {
                return state.lastSound;
            }
        }
        return null;
    }

    function updateEnemies(state, dungeon, dt) {
        dungeon.enemies.forEach(enemy => {
            const def = ns.CONFIG.enemies[enemy.kind];
            enemy.moveCooldown = Math.max(0, enemy.moveCooldown - dt);
            enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
            if (enemy.target) {
                enemy.target.ttl -= dt;
                if (enemy.target.ttl <= 0) enemy.target = null;
            }

            const playerDistance = ns.distance(enemy, state.player);
            if (playerDistance <= def.sense * 0.45 + state.hunt / 30) {
                enemy.awake = true;
                enemy.target = { x: state.player.x, y: state.player.y, ttl: 2.2 };
                enemy.state = 'stalking';
            }

            if (playerDistance <= 1.05 && enemy.attackCooldown <= 0) {
                damagePlayer(state, def.damage, `${enemy.kind} strikes from the echo.`);
                enemy.attackCooldown = 1.25;
            }

            if (enemy.moveCooldown > 0 || !enemy.awake) return;
            const target = chooseEnemyTarget(state, enemy);
            if (!target) {
                enemy.state = 'listening';
                return;
            }

            const path = dungeon.findPath(enemy, target);
            if (path.length > 1) {
                enemy.x = path[1].x;
                enemy.y = path[1].y;
            }
            const haste = Math.min(0.28, state.hunt / 260);
            enemy.moveCooldown = Math.max(0.18, def.speed - haste);
        });
    }

    ns.applyLootEffect = applyLootEffect;
    ns.damagePlayer = damagePlayer;
    ns.resolveArrival = resolveArrival;
    ns.updateEnemies = updateEnemies;
})(window);
