(function(window) {
    'use strict';

    const ns = window.EchoDungeon;

    ns.TILE_TYPES = {
        WALL: 'wall',
        FLOOR: 'floor',
        DOOR: 'door',
        GATE: 'gate'
    };

    ns.TRAP_TYPES = {
        SPIKES: 'spikes',
        BELL: 'bell',
        MINE: 'mine'
    };

    ns.LOOT_TYPES = {
        TUNING_FORK: 'tuningFork',
        SOFTSOLES: 'softsoles',
        SPLIT_ECHO: 'splitEcho',
        BONE_CHARM: 'boneCharm',
        HEART: 'heart'
    };

    ns.PULSE_TYPES = {
        whisper: {
            label: 'Whisper',
            range: 4,
            duration: 1.6,
            cooldown: 1.1,
            noise: 1.5,
            hunt: 3,
            color: '#83d8c2'
        },
        clap: {
            label: 'Clap',
            range: 7,
            duration: 1.9,
            cooldown: 2.15,
            noise: 5,
            hunt: 10,
            color: '#f0c676'
        },
        thunder: {
            label: 'Thunder',
            range: 11,
            duration: 2.25,
            cooldown: 4.2,
            noise: 9,
            hunt: 24,
            color: '#d84a3d'
        }
    };

    ns.CONFIG = {
        dungeon: {
            width: 45,
            height: 33,
            roomCount: 15,
            safeRadius: 5,
            keyCount: 3,
            trapCount: 22,
            lootCount: 14,
            secretCount: 9
        },
        player: {
            maxHealth: 5,
            walkCooldown: 0.16,
            dashCooldown: 0.09,
            dashNoise: 4,
            stepNoise: 0.45,
            personalAura: 1.45,
            damageGrace: 0.65
        },
        hunt: {
            max: 100,
            decayPerSecond: 2.1,
            dangerThreshold: 70
        },
        enemies: {
            listener: { health: 1, speed: 0.56, damage: 1, sense: 6, color: '#d84a3d' },
            stalker: { health: 2, speed: 0.42, damage: 1, sense: 4, color: '#b67cff' },
            bellwraith: { health: 3, speed: 0.78, damage: 2, sense: 8, color: '#f0c676' }
        },
        messages: {
            max: 4,
            ttl: 4.6
        }
    };
})(window);
