const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '../..');

function readGameFile(relativePath) {
  return fs.readFileSync(path.join(root, 'games/atc_sim', relativePath), 'utf8');
}

// The exact script list, in load order. Keeping this in the test is the point: the runtime uses
// plain ordered script tags with no module system, so a file added to js/ but not to index.html
// fails silently in the browser. This turns that into a red test.
const expectedScripts = [
  'js/namespace.js',
  'js/config.js',
  'js/core/rng.js',
  'js/core/geo.js',
  'js/core/clock.js',
  'js/core/eventLog.js',
  'js/data/aircraftTypes.js',
  'js/data/airports.js',
  'js/sim/aircraft.js',
  'js/sim/world.js',
  'js/commands/vocabulary.js',
  'js/commands/parser.js',
  'js/commands/pipeline.js',
  'js/scenarios/schema.js',
  'js/scenarios/tower_intro.js',
  'js/scoring/evaluation.js',
  'js/career/record.js',
  'js/render/towerView.js',
  'js/ui/hud.js',
  'js/ui/commandBar.js',
  'js/ui/debrief.js',
  'js/input.js',
  'js/game.js',
  'js/tutorial/steps.js',
  'js/tutorial/tutorial.js',
  'js/main.js'
];

describe('ATC Sim static structure', () => {
  const html = readGameFile('index.html');

  test('loads every runtime script exactly once, in dependency order', () => {
    const found = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(match => match[1]);
    expect(found).toEqual(expectedScripts);
  });

  test('every listed script exists on disk', () => {
    expectedScripts.forEach(relative => {
      expect(fs.existsSync(path.join(root, 'games/atc_sim', relative))).toBe(true);
    });
  });

  test('no js file is orphaned from index.html', () => {
    const jsRoot = path.join(root, 'games/atc_sim/js');

    function walk(directory) {
      return fs.readdirSync(directory, { withFileTypes: true }).reduce((files, entry) => {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) return files.concat(walk(full));
        if (entry.name.endsWith('.js')) files.push(path.relative(jsRoot, full).split(path.sep).join('/'));
        return files;
      }, []);
    }

    const onDisk = walk(jsRoot).map(name => 'js/' + name).sort();
    expect(onDisk).toEqual(expectedScripts.slice().sort());
  });

  test('keeps styles and behaviour out of the markup', () => {
    expect(html).toContain('<link rel="stylesheet" href="css/style.css">');
    expect(html).not.toMatch(/<style[\s>]/);
    expect(html).not.toMatch(/<script>([\s\S]*?)<\/script>/);
    expect(html).not.toContain('onclick=');
  });

  test('declares the elements the UI binds to', () => {
    [
      'scope-canvas', 'strip-board', 'selected-panel', 'comms-log', 'toast', 'readback-panel',
      'debrief-outcome', 'debrief-scores', 'debrief-metrics', 'debrief-close-btn',
      'debrief-career', 'debrief-career-note', 'debrief-new-career-btn', 'briefing-career-tier',
      'command-buttons', 'command-args', 'command-input', 'command-prompt', 'command-feedback',
      'sim-clock', 'clock-scale', 'pause-btn', 'speed-btn', 'help-btn', 'help-list',
      'start-shift-btn', 'objective-list', 'briefing-title',
      'tutorial-btn', 'tutorial-overlay', 'tutorial-ring', 'tutorial-callout',
      'tutorial-step-count', 'tutorial-title', 'tutorial-body', 'tutorial-hint',
      'tutorial-skip-btn', 'tutorial-next-btn'
    ].forEach(id => {
      expect(html).toContain('id="' + id + '"');
    });
  });

  test('screens are addressable by data-screen', () => {
    expect(html).toContain('data-screen="briefing"');
    expect(html).toContain('data-screen="play"');
  });

  test('stylesheet disables browser touch gestures over the scope', () => {
    expect(readGameFile('css/style.css')).toContain('touch-action: none');
  });
});

describe('ATC Sim catalog entry', () => {
  test('is registered in games.config.js', () => {
    const context = { window: {} };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(root, 'games.config.js'), 'utf8'), context);

    expect(context.window.GAMEHUB_GAMES).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          folder: 'atc_sim',
          name: 'ATC Sim',
          category: 'Simulation',
          input: 'Mouse + Keyboard',
          rendering: 'Canvas',
          saveSupport: 'Local'
        })
      ])
    );
  });
});
