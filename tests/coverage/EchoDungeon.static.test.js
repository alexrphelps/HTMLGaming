const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '../..');
const gameDir = path.join(root, 'games/echo_dungeon');
const gamePath = path.join(gameDir, 'index.html');
const configPath = path.join(root, 'games.config.js');
const expectedScripts = [
  'js/namespace.js',
  'js/config.js',
  'js/rng.js',
  'js/dungeon.js',
  'js/state.js',
  'js/sound.js',
  'js/entities.js',
  'js/input.js',
  'js/audio.js',
  'js/render.js',
  'js/ui.js',
  'js/game.js',
  'js/main.js'
];
const runtimeScripts = expectedScripts.filter(script => !['js/game.js', 'js/main.js'].includes(script));

function readGameFile(relativePath) {
  return fs.readFileSync(path.join(gameDir, relativePath), 'utf8');
}

function loadRuntime(scripts = runtimeScripts) {
  const sandbox = {
    window: {
      setTimeout,
      clearTimeout
    },
    console,
    Math,
    Date,
    setTimeout,
    clearTimeout
  };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  scripts.forEach(scriptPath => {
    vm.runInContext(readGameFile(scriptPath), sandbox, { filename: scriptPath });
  });
  return sandbox.window.EchoDungeon;
}

function countRevealed(dungeon) {
  return dungeon.tiles.filter(tile => tile.revealedUntil > 0).length;
}

describe('Echo Dungeon modular integration', () => {
  test('provides a clean iframe entry point with ordered external assets', () => {
    expect(fs.existsSync(gamePath)).toBe(true);

    for (const scriptPath of expectedScripts) {
      expect(fs.existsSync(path.join(gameDir, scriptPath))).toBe(true);
      expect(() => new Function(readGameFile(scriptPath))).not.toThrow();
    }

    const html = fs.readFileSync(gamePath, 'utf8');
    expect(html).toContain('<link rel="stylesheet" href="css/style.css">');
    expect(html).not.toMatch(/<style[\s>]/);
    expect(html).not.toMatch(/<script>([\s\S]*?)<\/script>/);
    expect(html).not.toContain('onclick=');
    expect([...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(match => match[1])).toEqual(expectedScripts);
  });

  test('is registered in the configured GameHub catalog', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(configPath, 'utf8'), sandbox);

    expect(sandbox.window.GAMEHUB_GAMES).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          folder: 'echo_dungeon',
          name: 'Echo Dungeon',
          category: 'Action RPG',
          difficulty: 'Medium',
          icon: 'ED',
          tags: ['2d', 'dungeon-crawler', 'stealth', 'fog-of-war', 'procedural', 'canvas'],
          input: 'Keyboard + Touch',
          rendering: 'Canvas',
          saveSupport: 'None',
          libraryList: 'polished'
        })
      ])
    );
  });

  test('deterministically creates a safe reachable dungeon', () => {
    const ed = loadRuntime();
    const first = ed.createRun(2468);
    const second = ed.createRun(2468);

    expect(first.dungeon.start).toEqual(second.dungeon.start);
    expect(first.dungeon.gate).toEqual(second.dungeon.gate);
    expect(first.dungeon.keys).toEqual(second.dungeon.keys);
    expect(first.dungeon.keys).toHaveLength(first.targetKeys);

    first.dungeon.keys.concat([first.dungeon.gate]).forEach(target => {
      expect(first.dungeon.findPath(first.dungeon.start, target).length).toBeGreaterThan(1);
    });

    first.dungeon.floorCells().forEach(({ x, y, tile }) => {
      if (ed.manhattan({ x, y }, first.dungeon.start) <= ed.CONFIG.dungeon.safeRadius) {
        expect(tile.trap).toBeNull();
        expect(tile.key).toBe(false);
      }
    });
    first.dungeon.enemies.forEach(enemy => {
      expect(ed.manhattan(enemy, first.dungeon.start)).toBeGreaterThan(ed.CONFIG.dungeon.safeRadius);
    });
  });

  test('larger pulses reveal more and attract monsters from farther away', () => {
    const ed = loadRuntime();
    const quiet = ed.createRun(99);
    const loud = ed.createRun(99);
    const quietEnemy = quiet.dungeon.enemies[0];
    const loudEnemy = loud.dungeon.enemies[0];

    quietEnemy.x = quiet.player.x + 10;
    quietEnemy.y = quiet.player.y;
    loudEnemy.x = loud.player.x + 10;
    loudEnemy.y = loud.player.y;

    const whisper = ed.emitPulse(quiet, quiet.dungeon, 'whisper');
    const thunder = ed.emitPulse(loud, loud.dungeon, 'thunder');

    expect(thunder.revealed).toBeGreaterThan(whisper.revealed);
    expect(countRevealed(loud.dungeon)).toBeGreaterThan(countRevealed(quiet.dungeon));
    expect(thunder.hunt).toBeGreaterThan(whisper.hunt);
    expect(quietEnemy.awake).toBe(false);
    expect(loudEnemy.awake).toBe(true);
  });

  test('loot, traps, decoys, and softsoles alter the run state', () => {
    const ed = loadRuntime();
    const state = ed.createRun(1357);
    const dungeon = state.dungeon;
    const target = dungeon.neighbors(state.player.x, state.player.y).find(pos => dungeon.isWalkable(pos.x, pos.y));
    const tile = dungeon.getTile(target.x, target.y);

    tile.loot = { kind: ed.LOOT_TYPES.TUNING_FORK, taken: false, revealedUntil: 0 };
    state.player.x = target.x;
    state.player.y = target.y;
    expect(ed.resolveArrival(state, dungeon, target.x, target.y)).toMatchObject({ kind: 'loot', loot: ed.LOOT_TYPES.TUNING_FORK });
    expect(state.decoys).toBe(2);
    expect(tile.loot.taken).toBe(true);

    const decoyEnemy = dungeon.enemies[0];
    decoyEnemy.x = state.player.x + 7;
    decoyEnemy.y = state.player.y;
    expect(ed.deployDecoy(state, dungeon)).toBe(true);
    expect(state.decoys).toBe(1);
    expect(decoyEnemy.awake).toBe(true);

    const trapTarget = dungeon.neighbors(state.player.x, state.player.y).find(pos => dungeon.isWalkable(pos.x, pos.y));
    const trapTile = dungeon.getTile(trapTarget.x, trapTarget.y);
    trapTile.trap = { kind: ed.TRAP_TYPES.SPIKES, armed: true, revealedUntil: 0 };
    state.player.damageCooldown = 0;
    state.player.x = trapTarget.x;
    state.player.y = trapTarget.y;
    const beforeHealth = state.player.health;
    ed.resolveArrival(state, dungeon, trapTarget.x, trapTarget.y);
    expect(state.player.health).toBe(beforeHealth - 1);
    expect(trapTile.trap.armed).toBe(false);

    const noisy = ed.createRun(22);
    const quiet = ed.createRun(22);
    noisy.dungeon.enemies[0].x = noisy.player.x + 4;
    noisy.dungeon.enemies[0].y = noisy.player.y;
    quiet.dungeon.enemies[0].x = quiet.player.x + 4;
    quiet.dungeon.enemies[0].y = quiet.player.y;
    quiet.upgrades.softsoles = true;

    ed.makeFootstepNoise(noisy, noisy.dungeon, ed.CONFIG.player.dashNoise);
    ed.makeFootstepNoise(quiet, quiet.dungeon, ed.CONFIG.player.dashNoise);
    expect(noisy.hunt).toBeGreaterThan(quiet.hunt);
  });
});
