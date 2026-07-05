(function(window) {
    'use strict';

    const ns = window.EchoDungeon;

    function pushMessage(state, text, tone = 'normal') {
        state.messages.unshift({
            text,
            tone,
            ttl: ns.CONFIG.messages.ttl
        });
        state.messages = state.messages.slice(0, ns.CONFIG.messages.max);
    }

    function createRun(seed = Date.now()) {
        const dungeon = new ns.Dungeon(seed);
        const state = {
            seed,
            dungeon,
            mode: 'playing',
            time: 0,
            floor: 'I',
            player: {
                x: dungeon.start.x,
                y: dungeon.start.y,
                facing: { x: 1, y: 0 },
                health: ns.CONFIG.player.maxHealth,
                maxHealth: ns.CONFIG.player.maxHealth,
                moveCooldown: 0,
                damageCooldown: 0,
                idleTime: 0
            },
            keys: 0,
            targetKeys: ns.CONFIG.dungeon.keyCount,
            hunt: 0,
            pulseCooldowns: {
                whisper: 0,
                clap: 0,
                thunder: 0
            },
            pulses: [],
            echoes: [],
            decoys: 1,
            upgrades: {
                softsoles: false,
                splitEcho: false,
                boneCharm: false
            },
            lastSound: null,
            messages: [],
            statusText: 'The dungeon is black. Send a pulse.'
        };

        pushMessage(state, 'Move with WASD or arrows. Send pulses with 1, 2, and 3.', 'hint');
        return state;
    }

    function tickMessages(state, dt) {
        state.messages.forEach(message => {
            message.ttl -= dt;
        });
        state.messages = state.messages.filter(message => message.ttl > 0);
    }

    ns.createRun = createRun;
    ns.pushMessage = pushMessage;
    ns.tickMessages = tickMessages;
})(window);
