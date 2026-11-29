const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { loadRuntime } = require('../helpers/atcSimRuntime');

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
  'js/data/airspace.js',
  'js/sim/aircraft.js',
  'js/sim/groundTraffic.js',
  'js/sim/conflictProbe.js',
  'js/sim/separation.js',
  'js/sim/sequencing.js',
  'js/sim/replay.js',
  'js/sim/supervisor.js',
  'js/sim/world.js',
  'js/audio/soundEngine.js',
  'js/commands/vocabulary.js',
  'js/commands/parser.js',
  'js/commands/pipeline.js',
  'js/scenarios/schema.js',
  'js/scenarios/injects.js',
  'js/scenarios/tower_intro.js',
  'js/scenarios/rdg_tower_dev_1.js',
  'js/scenarios/rdg_tower_dev_2.js',
  'js/scenarios/rdg_tower_dev_3.js',
  'js/scenarios/rdg_tower_dev_4.js',
  'js/scenarios/rdg_tower_cpc_1.js',
  'js/scenarios/rdg_tower_cpc_2.js',
  'js/scenarios/rdg_tower_cpc_3.js',
  'js/scenarios/rdg_tower_cpc_4.js',
  'js/scenarios/rdg_tower_cpc_5.js',
  'js/scenarios/cdr_tower_dev_1.js',
  'js/scenarios/cdr_tower_dev_2.js',
  'js/scenarios/cdr_tower_dev_3.js',
  'js/scenarios/dsv_tower_dev_1.js',
  'js/scenarios/dsv_tower_dev_2.js',
  'js/scenarios/dsv_tower_dev_3.js',
  'js/scenarios/dsv_tower_cpc_1.js',
  'js/scenarios/dsv_tower_cpc_2.js',
  'js/scenarios/dsv_tower_cpc_3.js',
  'js/scenarios/dsv_tower_cpc_4.js',
  'js/scenarios/hbv_tower_cpc_1.js',
  'js/scenarios/hbv_tower_cpc_2.js',
  'js/scenarios/hbv_tower_cpc_3.js',
  'js/scenarios/hbv_tower_cpc_4.js',
  'js/scenarios/hbv_tower_sup_1.js',
  'js/scenarios/hbv_tower_sup_2.js',
  'js/scenarios/hbv_tower_sup_3.js',
  'js/scenarios/mmt_tower_cpc_1.js',
  'js/scenarios/mmt_tower_cpc_2.js',
  'js/scenarios/mmt_tower_cpc_3.js',
  'js/scenarios/mmt_tower_sup_1.js',
  'js/scenarios/mmt_tower_sup_2.js',
  'js/scenarios/mmt_tower_sup_3.js',
  'js/scenarios/mmt_tower_mgr_1.js',
  'js/scenarios/mmt_tower_mgr_2.js',
  'js/scenarios/mmt_tower_mgr_3.js',
  'js/scenarios/rdg_tracon_dev_1.js',
  'js/scenarios/rdg_tracon_dev_2.js',
  'js/scenarios/rdg_tracon_dev_3.js',
  'js/scenarios/rdg_tracon_cpc_1.js',
  'js/scenarios/rdg_tracon_cpc_2.js',
  'js/scenarios/rdg_tracon_cpc_3.js',
  'js/scenarios/rdg_tracon_cpc_4.js',
  'js/scenarios/rdg_enroute_dev_1.js',
  'js/scenarios/rdg_enroute_dev_2.js',
  'js/scenarios/rdg_enroute_dev_3.js',
  'js/scenarios/rdg_enroute_cpc_1.js',
  'js/scenarios/rdg_enroute_cpc_2.js',
  'js/scenarios/rdg_enroute_cpc_3.js',
  'js/scenarios/sandbox.js',
  'js/scoring/evaluation.js',
  'js/career/record.js',
  'js/career/shiftPlan.js',
  'js/render/scopeBase.js',
  'js/render/towerView.js',
  'js/render/radarView.js',
  'js/ui/hud.js',
  'js/ui/commandBar.js',
  'js/ui/debrief.js',
  'js/ui/incidentReview.js',
  'js/ui/jobBoard.js',
  'js/ui/disciplineSelect.js',
  'js/ui/opsDeck.js',
  'js/ui/scenarioEditor.js',
  'js/input.js',
  'js/game.js',
  'js/tutorial/steps.js',
  'js/tutorial/tutorial.js',
  'js/boot.js',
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
      'briefing-status-note',
      'debrief-review-incident-btn', 'incident-screen', 'incident-timeline', 'incident-close-btn',
      'sandbox-btn', 'sandbox-screen', 'sandbox-wind-direction', 'sandbox-wind-speed',
      'sandbox-density', 'sandbox-launch-btn', 'sandbox-cancel-btn', 'exit-sandbox-btn',
      'command-buttons', 'command-args', 'command-input', 'command-prompt', 'command-feedback',
      'sim-clock', 'clock-scale', 'pause-btn', 'speed-btn', 'help-btn', 'help-list',
      'start-shift-btn', 'objective-list', 'briefing-title', 'app-facility',
      'jobs-btn', 'jobs-screen', 'jobs-close-btn', 'job-board-list',
      'discipline-screen', 'discipline-list', 'discipline-note',
      'tutorial-btn', 'tutorial-overlay', 'tutorial-ring', 'tutorial-callout',
      'tutorial-step-count', 'tutorial-title', 'tutorial-body', 'tutorial-hint',
      'tutorial-skip-btn', 'tutorial-next-btn',
      'sequence-panel', 'atis-runway-btn', 'audio-btn', 'voice-btn',
      'ops-deck-btn', 'ops-deck-panel', 'incident-replay-canvas',
      'editor-btn', 'editor-screen', 'editor-json'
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

describe('ATC Sim airport geometry', () => {
  // The tower view draws every runway from its threshold x/y coordinates alone (render/towerView.js
  // drawRunway), while every sim calculation (localizer alignment, crosswind, spawn placement) uses
  // the declared `heading` field instead (core/geo.js). Those two must describe the same runway, or
  // the drawn runway visibly points a different way than the one aircraft actually fly.
  const AtcSim = loadRuntime();
  const Geo = AtcSim.Geo;

  test('each runway end\'s threshold geometry matches its declared heading', () => {
    Object.values(AtcSim.Airports.AIRPORTS).forEach(airport => {
      airport.runways.forEach(runway => {
        const [first, second] = runway.ends;
        const bearing = Geo.bearing(
          first.threshold.x, first.threshold.y, second.threshold.x, second.threshold.y
        );
        expect(Geo.turnDelta(first.heading, bearing)).toBeCloseTo(0, 0);
        expect(Geo.turnDelta(second.heading, bearing + 180)).toBeCloseTo(0, 0);
      });
    });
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
