(function(window) {
    'use strict';

    window.addEventListener('DOMContentLoaded', () => {
        const game = new window.EchoDungeon.Game();
        window.echoDungeonGame = game;
        game.start();
    });
})(window);
