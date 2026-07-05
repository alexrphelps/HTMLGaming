(function(window) {
    'use strict';

    const ns = window.EchoDungeon;

    class Rng {
        constructor(seed) {
            const normalized = Number.isFinite(seed) ? Math.floor(seed) : Date.now();
            this.seed = (normalized >>> 0) || 1;
        }

        next() {
            this.seed = (1664525 * this.seed + 1013904223) >>> 0;
            return this.seed / 4294967296;
        }

        int(min, max) {
            return Math.floor(this.next() * (max - min + 1)) + min;
        }

        chance(probability) {
            return this.next() < probability;
        }

        pick(items) {
            return items[this.int(0, items.length - 1)];
        }

        shuffle(items) {
            const copy = items.slice();
            for (let index = copy.length - 1; index > 0; index--) {
                const swapIndex = this.int(0, index);
                const temp = copy[index];
                copy[index] = copy[swapIndex];
                copy[swapIndex] = temp;
            }
            return copy;
        }
    }

    ns.Rng = Rng;
})(window);
