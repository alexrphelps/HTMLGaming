(function initLightpathConfig(root) {
  'use strict';

  const Lightpath = root.Lightpath;

  Lightpath.CONFIG = {
    // The v1 key is only ever read, never written and never deleted: it is the migration
    // source for players who saved before the v2 envelope existed, and leaving it in place
    // means rolling back to an older build still finds their progress.
    storageKey: 'lightpath:save:v1',
    saveKey: 'lightpath:save:v2',
    saveVersion: 2,

    // Ids are declared before the tables that describe them so persistence can whitelist a
    // stored value without depending on modules that load later.
    modeIds: ['endless', 'timeAttack', 'noMistakes', 'prediction'],
    tierIds: ['gentle', 'standard', 'harsh'],

    // Extra rules unlock as the ladder climbs. Every one of them is applied *after* the board
    // is carved, is derived from the board's own solved route, and is free to decline - which
    // is what keeps a board solvable by construction no matter which rules land on it.
    mechanics: {
      // Application order. Later passes see what earlier ones did, so bridges run before
      // strands (a strand boundary must not fall on a bridge) and one-ways run after both.
      order: ['risk', 'waypoints', 'bridge', 'strands', 'oneWays'],

      // Too many rules on one board stops being a puzzle and starts being noise.
      concurrency: [
        { untilLevel: 59, count: 2 },
        { untilLevel: 160, count: 3 },
        { untilLevel: 0, count: 4 }
      ],

      risk: { unlockLevel: 8, minCount: 1, maxCount: 5, perLevels: 40, wickWindow: 0.34 },
      // 9 is the pip-rendering ceiling (see waypointPips below), so the cap now reaches
      // exactly what the renderer can draw instead of stopping short of it.
      waypoints: { unlockLevel: 14, minCount: 2, maxCount: 9, perLevels: 22, minSpacing: 3 },
      oneWays: { unlockLevel: 22, minCount: 1, maxCount: 8, perLevels: 26 },
      bridge: { unlockLevel: 30 },
      strands: {
        unlockLevel: 40,
        // Board level to trail count. The last entry at or below the level wins.
        counts: [
          { fromLevel: 40, count: 2 },
          { fromLevel: 70, count: 3 },
          { fromLevel: 110, count: 4 },
          { fromLevel: 170, count: 5 },
          { fromLevel: 240, count: 6 }
        ],
        minLength: 4
      }
    },

    // One declarative row per mode. Everything that varies between modes lives here rather
    // than in scattered `if (mode === ...)` checks, so the HUD, the controls and the input
    // handlers all read the same rules. `available` gates a mode out of the picker until its
    // behaviour actually exists.
    modes: {
      endless: {
        id: 'endless',
        label: 'Endless',
        blurb: 'Climb the ladder one board at a time. Reroll anything you do not like.',
        available: true,
        ladder: 'curve',
        allowUndo: true,
        allowReset: true,
        allowReroll: true,
        timed: false,
        strandsOnMistake: false
      },
      timeAttack: {
        id: 'timeAttack',
        label: 'Time Attack',
        blurb: 'Solve as far up the ladder as you can before the clock runs out.',
        available: true,
        ladder: 'curve',
        allowUndo: true,
        allowReset: true,
        allowReroll: false,
        timed: true,
        strandsOnMistake: false,
        startMs: 180000,
        gainPerSolveMs: 20000,
        failPenaltyMs: 15000,
        undoCostMs: 500
      },
      noMistakes: {
        id: 'noMistakes',
        label: 'No Mistakes',
        blurb: 'No undo, no reset. One move that strands the board ends the run.',
        available: true,
        ladder: 'curve',
        allowUndo: false,
        allowReset: false,
        allowReroll: true,
        timed: false,
        strandsOnMistake: true
      },
      prediction: {
        id: 'prediction',
        label: 'Prediction',
        blurb: 'Study the board, watch it fade, then solve it from memory.',
        available: true,
        ladder: 'small',
        allowUndo: true,
        allowReset: true,
        allowReroll: true,
        timed: false,
        strandsOnMistake: false,
        revealMs: 3000,
        revealPerCellMs: 40,
        maxCells: 49,
        // The highest curve level whose board still fits the cell cap (7x7 = 49; the next
        // stage is 8x8 = 64) - past this, prediction boards stop growing rather than turning
        // into a memory test nobody could pass.
        maxLevel: 18,
        peekPenalty: -40
      }
    },

    // Tiers transform the spec a level already resolved to, rather than duplicating the
    // curve. `standard` must stay an exact identity: the curve is authored against it.
    tiers: {
      gentle: {
        id: 'gentle',
        label: 'Gentle',
        blurb: 'Smaller boards and sparser voids.',
        wallScale: 0.7,
        sizeShift: -1,
        scoreMultiplier: 0.85,
        undoBudget: 8
      },
      standard: {
        id: 'standard',
        label: 'Standard',
        blurb: 'The curve as authored.',
        wallScale: 1,
        sizeShift: 0,
        scoreMultiplier: 1,
        undoBudget: 5
      },
      harsh: {
        id: 'harsh',
        label: 'Harsh',
        blurb: 'Bigger boards, denser voids, and points to match.',
        wallScale: 1.25,
        sizeShift: 1,
        scoreMultiplier: 1.2,
        undoBudget: 3
      }
    },

    persistence: {
      // Progress is written on every round resolution; the play clock is written at most
      // this often, so a long session does not touch storage once per frame.
      throttleMs: 10000,
      // A frame gap longer than this means the tab was backgrounded rather than played, so
      // it must not count towards time played.
      maxFrameDeltaMs: 1000
    },

    stats: {
      recentLimit: 20
    },

    scoring: {
      base: 120,
      perCell: 8,
      perWall: 4,
      // Retracing costs points, and a solve with no rewind at all earns a flat bonus. The
      // floor keeps a messy solve worth playing out rather than worth abandoning.
      efficiency: { perExtraStep: -3, minPoints: -240, perfectBonus: 60 },
      speed: { parMsPerCell: 900, maxBonus: 200 },
      combo: { step: 0.1, max: 2 },
      risk: { pivotBonus: 40, wickBonus: 30, missPenalty: -25 },
      mechanicBonus: { waypoints: 40, oneWays: 50, bridge: 60, strands: 80 },
      minTotal: 10
    },

    generation: {
      // Backbite moves per grid cell before the first wall is carved, and between each
      // later removal. More mixing means walls scattered more evenly across the board.
      mixMultiplier: 4,
      mixPerRemoval: 24,
      carveRetries: 8,
      strictBlobAttempts: 3,
      polishMoves: 400,
      maxAttempts: 8,
      // Only used by the independent solver: the optional uniqueness gate and the tests.
      nodeBudget: 200000,
      enforceUnique: false,
      uniqueMaxCells: 49,
      solutionCap: 2
    },

    render: {
      size: 720,
      inset: 26,
      tileGap: 0.13,
      cornerRadius: 0.2,
      pathWidth: 0.3,
      glowWidth: 0.46,
      markerRadius: 0.26,
      pulsePeriodMs: 1700,
      sweepDurationMs: 1400,
      // The board layer (voids, tiles, rune marks) only changes when the trail changes, so
      // it is drawn to an offscreen canvas and blitted per frame instead of being rebuilt
      // from a few hundred rounded rects sixty times a second. Turned off, or when no
      // offscreen context can be obtained, drawing falls back to the direct per-cell loop.
      cacheBoardLayer: true
    },

    palette: {
      backdrop: '#0b0716',
      tile: '#1c1531',
      tileEdge: '#2f2452',
      tileCovered: '#3a2b57',
      rune: 'rgba(255, 228, 176, 0.3)',
      runeCovered: 'rgba(255, 240, 205, 0.62)',
      voidFill: '#05030c',
      voidEdge: 'rgba(126, 100, 168, 0.2)',
      path: '#ffcf7d',
      pathCore: '#fff7e3',
      pathGlow: 'rgba(255, 176, 74, 0.6)',
      start: '#7fd4ff',
      end: '#c9a4ff',
      endLit: '#ffe6a6',
      endFail: '#ff8a8a',
      head: 'rgba(255, 246, 219, 0.85)',
      waypoint: 'rgba(201, 164, 255, 0.55)',
      waypointNext: '#e2c9ff',
      waypointLit: '#ffe6a6',
      oneWay: 'rgba(127, 212, 255, 0.75)',
      riskPivot: 'rgba(255, 207, 125, 0.5)',
      riskWick: 'rgba(255, 138, 138, 0.5)',
      bridge: 'rgba(201, 164, 255, 0.55)',
      bridgeDone: '#ffe6a6',
      // Split-trail colours, one set per strand index. The first entry matches the ordinary
      // single-trail palette exactly, so a board with only one strand looks identical to
      // today's board - colour only starts varying once there is more than one trail to
      // tell apart.
      strandColours: [
        { path: '#ffcf7d', core: '#fff7e3', glow: 'rgba(255, 176, 74, 0.6)', ring: '#ffcf7d' },
        { path: '#7de0ff', core: '#e8fbff', glow: 'rgba(74, 200, 255, 0.6)', ring: '#7de0ff' },
        { path: '#c9a4ff', core: '#f3e8ff', glow: 'rgba(160, 110, 255, 0.6)', ring: '#c9a4ff' },
        { path: '#ffa8d6', core: '#ffe8f4', glow: 'rgba(255, 110, 180, 0.6)', ring: '#ffa8d6' }
      ]
    },

    // Each stage covers levels up to `untilLevel`. Wall count interpolates across the
    // stage so difficulty climbs inside a grid size before the grid grows again.
    curve: [
      { untilLevel: 3, cols: 4, rows: 4, minWalls: 0, maxWalls: 2, endpointMode: 'corners' },
      { untilLevel: 7, cols: 5, rows: 5, minWalls: 2, maxWalls: 5, endpointMode: 'edges' },
      { untilLevel: 12, cols: 6, rows: 6, minWalls: 3, maxWalls: 8, endpointMode: 'edges' },
      { untilLevel: 18, cols: 7, rows: 7, minWalls: 5, maxWalls: 11, endpointMode: 'edges' },
      { untilLevel: 25, cols: 8, rows: 8, minWalls: 6, maxWalls: 14, endpointMode: 'interior' },
      { untilLevel: 34, cols: 9, rows: 9, minWalls: 10, maxWalls: 16, endpointMode: 'interior' },
      { untilLevel: 44, cols: 10, rows: 10, minWalls: 10, maxWalls: 22, endpointMode: 'interior' },
      { untilLevel: 52, cols: 11, rows: 10, minWalls: 12, maxWalls: 24, endpointMode: 'edges' },
      { untilLevel: 62, cols: 11, rows: 11, minWalls: 14, maxWalls: 27, endpointMode: 'interior' },
      { untilLevel: 72, cols: 12, rows: 11, minWalls: 16, maxWalls: 30, endpointMode: 'interior' },
      { untilLevel: 84, cols: 12, rows: 12, minWalls: 18, maxWalls: 33, endpointMode: 'edges' },
      { untilLevel: 96, cols: 13, rows: 12, minWalls: 20, maxWalls: 36, endpointMode: 'interior' },
      { untilLevel: 110, cols: 13, rows: 13, minWalls: 22, maxWalls: 40, endpointMode: 'interior' },
      { untilLevel: 125, cols: 14, rows: 13, minWalls: 24, maxWalls: 43, endpointMode: 'edges' },
      { untilLevel: 140, cols: 14, rows: 14, minWalls: 26, maxWalls: 47, endpointMode: 'interior' },
      { untilLevel: 160, cols: 15, rows: 14, minWalls: 28, maxWalls: 50, endpointMode: 'interior' },
      { untilLevel: 180, cols: 15, rows: 15, minWalls: 30, maxWalls: 54, endpointMode: 'anywhere' },
      { untilLevel: 200, cols: 16, rows: 15, minWalls: 32, maxWalls: 58, endpointMode: 'anywhere' },
      { untilLevel: 220, cols: 16, rows: 16, minWalls: 34, maxWalls: 62, endpointMode: 'anywhere' }
    ],

    // Past the table the grid keeps widening rather than settling at one size: every
    // `growEveryLevels` levels the shorter side catches up to the longer one, then both
    // grow together - the same alternating pattern the authored table above uses - until
    // each axis hits its cap. Wall density and endpoint placement still cycle on their own
    // periods on top of that, so combinations keep recombining instead of repeating.
    endless: {
      growEveryLevels: 20,
      maxCols: 26,
      maxRows: 26,
      wallRatios: [0.16, 0.19, 0.22, 0.25, 0.28],
      endpointModes: ['interior', 'edges', 'anywhere']
    },

    // Rune marks are drawn geometrically rather than as text glyphs: no font
    // dependency, no character-encoding risk, and they stay legible on small tiles.
    // Each entry is a stroke list in unit tile space (0..1), picked per cell.
    runeMarks: [
      [[0.5, 0.28, 0.5, 0.72]],
      [[0.3, 0.3, 0.7, 0.7], [0.7, 0.3, 0.3, 0.7]],
      [[0.5, 0.28, 0.5, 0.72], [0.5, 0.4, 0.7, 0.28]],
      [[0.34, 0.3, 0.34, 0.7], [0.34, 0.3, 0.66, 0.5], [0.34, 0.7, 0.66, 0.5]],
      [[0.5, 0.26, 0.72, 0.5], [0.72, 0.5, 0.5, 0.74], [0.5, 0.74, 0.28, 0.5], [0.28, 0.5, 0.5, 0.26]],
      [[0.32, 0.32, 0.68, 0.32], [0.5, 0.32, 0.5, 0.7]],
      [[0.34, 0.72, 0.5, 0.28], [0.5, 0.28, 0.66, 0.72]],
      [[0.5, 0.26, 0.5, 0.74], [0.5, 0.44, 0.7, 0.3], [0.5, 0.44, 0.3, 0.3]]
    ],

    // Waypoint numbers are pip clusters for the same reason rune marks are strokes: no font
    // dependency, and a dice-style cluster stays countable at a 15x15 tile size where a digit
    // would not. Nine is the ceiling, which is why the pass caps the count there.
    waypointPips: [
      [[0.5, 0.5]],
      [[0.34, 0.34], [0.66, 0.66]],
      [[0.3, 0.3], [0.5, 0.5], [0.7, 0.7]],
      [[0.34, 0.34], [0.66, 0.34], [0.34, 0.66], [0.66, 0.66]],
      [[0.32, 0.32], [0.68, 0.32], [0.5, 0.5], [0.32, 0.68], [0.68, 0.68]],
      [[0.32, 0.3], [0.32, 0.5], [0.32, 0.7], [0.68, 0.3], [0.68, 0.5], [0.68, 0.7]],
      [[0.32, 0.3], [0.32, 0.5], [0.32, 0.7], [0.68, 0.3], [0.68, 0.5], [0.68, 0.7], [0.5, 0.5]],
      [[0.3, 0.28], [0.5, 0.28], [0.7, 0.28], [0.3, 0.5], [0.7, 0.5], [0.3, 0.72], [0.5, 0.72], [0.7, 0.72]],
      [[0.3, 0.28], [0.5, 0.28], [0.7, 0.28], [0.3, 0.5], [0.5, 0.5], [0.7, 0.5], [0.3, 0.72], [0.5, 0.72], [0.7, 0.72]]
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
