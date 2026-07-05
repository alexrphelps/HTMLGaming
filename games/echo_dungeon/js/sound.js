(function(window) {
    'use strict';

    const ns = window.EchoDungeon;
    const TILE = ns.TILE_TYPES;

    function distance(a, b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    function markRevealed(tile, until, intensity) {
        tile.revealedUntil = Math.max(tile.revealedUntil, until);
        tile.echo = Math.max(tile.echo || 0, intensity);
        if (tile.type !== TILE.FLOOR || tile.key || tile.loot || tile.trap) {
            tile.memory = true;
        }
        if (tile.trap) tile.trap.revealedUntil = Math.max(tile.trap.revealedUntil || 0, until);
        if (tile.loot && !tile.loot.taken) tile.loot.revealedUntil = Math.max(tile.loot.revealedUntil || 0, until);
    }

    function revealTiles(state, dungeon, originX, originY, range, duration, kind) {
        const now = state.time;
        let revealed = 0;
        const secretBoost = state.upgrades.boneCharm ? 2 : 0;
        for (let y = Math.floor(originY - range - secretBoost); y <= Math.ceil(originY + range + secretBoost); y++) {
            for (let x = Math.floor(originX - range - secretBoost); x <= Math.ceil(originX + range + secretBoost); x++) {
                const tile = dungeon.getTile(x, y);
                if (!tile) continue;
                const dist = distance({ x, y }, { x: originX, y: originY });
                const inMainPulse = dist <= range;
                const inSecretPulse = tile.secret && dist <= range + secretBoost && (kind === 'clap' || kind === 'thunder');
                if (!inMainPulse && !inSecretPulse) continue;

                if (tile.secret && inSecretPulse) {
                    tile.secretRevealed = true;
                    tile.type = TILE.FLOOR;
                    tile.memory = true;
                }

                const intensity = Math.max(0.12, 1 - dist / Math.max(range, 1));
                markRevealed(tile, now + duration * (0.6 + intensity * 0.5), intensity);
                revealed++;
            }
        }

        dungeon.enemies.forEach(enemy => {
            const dist = distance(enemy, { x: originX, y: originY });
            if (dist <= range + 0.5) {
                enemy.revealUntil = Math.max(enemy.revealUntil || 0, now + duration);
            }
        });

        return revealed;
    }

    function attractEnemies(state, dungeon, origin, noise, ttl = 6) {
        let attracted = 0;
        dungeon.enemies.forEach(enemy => {
            const def = ns.CONFIG.enemies[enemy.kind];
            const reach = noise + def.sense + state.hunt / 18;
            if (distance(enemy, origin) <= reach) {
                enemy.awake = true;
                enemy.target = { x: origin.x, y: origin.y, ttl };
                enemy.alert = Math.max(enemy.alert || 0, noise);
                enemy.state = 'hunting';
                attracted++;
            }
        });
        return attracted;
    }

    function emitPulse(state, dungeon, kind, options = {}) {
        const config = ns.PULSE_TYPES[kind];
        if (!config || state.mode !== 'playing') return false;
        if (!options.free && state.pulseCooldowns[kind] > 0) return false;

        const origin = options.origin || { x: state.player.x, y: state.player.y };
        const range = options.range || config.range;
        const duration = options.duration || config.duration;
        const noise = options.noise === undefined ? config.noise : options.noise;
        const huntGain = options.hunt === undefined ? config.hunt : options.hunt;

        state.pulseCooldowns[kind] = options.free ? state.pulseCooldowns[kind] : config.cooldown;
        const revealed = revealTiles(state, dungeon, origin.x, origin.y, range, duration, kind);

        if (state.upgrades.splitEcho && kind !== 'whisper' && !options.secondary) {
            const facing = state.player.facing;
            const sideA = { x: origin.x - facing.y * 2, y: origin.y + facing.x * 2 };
            const sideB = { x: origin.x + facing.y * 2, y: origin.y - facing.x * 2 };
            revealTiles(state, dungeon, sideA.x, sideA.y, Math.max(3, range * 0.55), duration * 0.75, kind);
            revealTiles(state, dungeon, sideB.x, sideB.y, Math.max(3, range * 0.55), duration * 0.75, kind);
        }

        const charmMultiplier = state.upgrades.boneCharm ? 1.2 : 1;
        state.hunt = Math.min(ns.CONFIG.hunt.max, state.hunt + huntGain * charmMultiplier);
        state.lastSound = { x: origin.x, y: origin.y, noise, ttl: 5 };
        const attracted = attractEnemies(state, dungeon, origin, noise, 7);

        state.pulses.push({
            x: origin.x,
            y: origin.y,
            range,
            kind,
            color: config.color,
            start: state.time,
            duration: 0.72
        });

        if (!options.silentMessage) {
            ns.pushMessage(state, `${config.label} revealed ${revealed} shapes. ${attracted ? `${attracted} heard it.` : 'Nothing answered.'}`, attracted ? 'danger' : 'normal');
        }

        return { revealed, attracted, hunt: state.hunt };
    }

    function makeFootstepNoise(state, dungeon, loudness) {
        const reduced = state.upgrades.softsoles ? loudness * 0.35 : loudness;
        if (reduced <= 0.3) return 0;
        const origin = { x: state.player.x, y: state.player.y };
        state.lastSound = { x: origin.x, y: origin.y, noise: reduced, ttl: 2.4 };
        state.hunt = Math.min(ns.CONFIG.hunt.max, state.hunt + reduced * 0.65);
        return attractEnemies(state, dungeon, origin, reduced, 3);
    }

    function deployDecoy(state, dungeon) {
        if (state.decoys <= 0 || state.mode !== 'playing') return false;
        const facing = state.player.facing;
        let target = { x: state.player.x, y: state.player.y };
        for (let step = 0; step < 5; step++) {
            const next = { x: target.x + facing.x, y: target.y + facing.y };
            if (!dungeon.isWalkable(next.x, next.y)) break;
            target = next;
        }

        state.decoys--;
        revealTiles(state, dungeon, target.x, target.y, 3.2, 1.3, 'whisper');
        const attracted = attractEnemies(state, dungeon, target, 10, 7.5);
        state.pulses.push({
            x: target.x,
            y: target.y,
            range: 3.2,
            kind: 'decoy',
            color: '#f0c676',
            start: state.time,
            duration: 0.9
        });
        ns.pushMessage(state, `The fork sings ahead. ${attracted ? `${attracted} turn away.` : 'No one takes the bait.'}`, 'hint');
        return true;
    }

    function updateSoundState(state, dt) {
        Object.keys(state.pulseCooldowns).forEach(kind => {
            state.pulseCooldowns[kind] = Math.max(0, state.pulseCooldowns[kind] - dt);
        });
        const decay = ns.CONFIG.hunt.decayPerSecond * (state.upgrades.boneCharm ? 0.62 : 1);
        state.hunt = Math.max(0, state.hunt - decay * dt);
        if (state.lastSound) {
            state.lastSound.ttl -= dt;
            if (state.lastSound.ttl <= 0) state.lastSound = null;
        }
        state.pulses = state.pulses.filter(pulse => state.time - pulse.start <= pulse.duration);
        state.dungeon.tiles.forEach(tile => {
            tile.echo = Math.max(0, (tile.echo || 0) - dt * 0.85);
        });
    }

    ns.distance = distance;
    ns.revealTiles = revealTiles;
    ns.emitPulse = emitPulse;
    ns.attractEnemies = attractEnemies;
    ns.makeFootstepNoise = makeFootstepNoise;
    ns.deployDecoy = deployDecoy;
    ns.updateSoundState = updateSoundState;
})(window);
