(function initRingfallConfig(root) {
  'use strict';

  const Ringfall = root.Ringfall;

  Ringfall.CONFIG = {
    // Board topology
    OUTER_RING_SIZE: 36,
    INNER_LINE_LENGTH: 6,
    JUNCTION_OUTER_INDICES: [0, 12, 24],

    // Dice
    DICE_SIDES: 6,

    // Lives
    STARTING_LIVES: 5,
    MAX_LIVES: 7,

    // Items
    MAX_ITEMS_HELD: 3,

    // Pacing / sudden death
    SUDDEN_DEATH_LAP_THRESHOLD: 3,
    SUDDEN_DEATH_HAZARD_WEIGHT_MULTIPLIER: 1.6,

    // AI tuning
    AI_RISK_AVERSION: 0.5, // 0 = reckless, 1 = very cautious
    AI_LOW_LIFE_THRESHOLD: 2,
    AI_ITEM_USE_CHANCE: 0.65,

    // Players
    MIN_PLAYERS: 2,
    MAX_PLAYERS: 4,

    PLAYER_COLORS: ['#ff5c72', '#3fd3ff', '#ffd93f', '#7cff6b'],
    PLAYER_NAMES: ['Player 1', 'Player 2', 'Player 3', 'Player 4'],

    // Timing (ms) for AI turn pacing in the functional-first build
    AI_TURN_DELAY_MS: 550,
    LOG_MAX_ENTRIES: 60
  };
})(typeof window !== 'undefined' ? window : globalThis);
