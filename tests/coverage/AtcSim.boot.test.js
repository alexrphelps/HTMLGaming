const { loadUiRuntime } = require('../helpers/atcSimRuntime');

// AtcSim.boot() (js/boot.js) - the rebootable version of what main.js used to do once. Sandbox
// Mode (js/scenarios/sandbox.js, wired in input.js) is the reason it needs to exist: launching or
// exiting sandbox relaunches the whole game with a different scenario, without a page reload.

function skipTutorial(AtcSim) {
  if (AtcSim.tutorial && AtcSim.tutorial.active) AtcSim.tutorial.skip();
}

// Both career persistence (Phase 4) and the tutorial's has-seen flag live in the same shared
// jsdom localStorage across this whole test file - clear both, mirroring the beforeEach pattern
// already established in AtcSim.tutorial.test.js/AtcSim.career.test.js.
beforeEach(() => {
  ['atc_sim:save:v1', 'atc_sim:tutorial:v1'].forEach(key => {
    try {
      global.localStorage.removeItem(key);
    } catch (error) {
      // Nothing to clear.
    }
  });
});

describe('ATC Sim reboot', () => {
  test('rebooting does not double-wire input listeners', () => {
    const AtcSim = loadUiRuntime();
    const doc = global.document;
    AtcSim.boot('tower_intro');
    skipTutorial(AtcSim);
    AtcSim.boot('tower_intro');
    skipTutorial(AtcSim);

    doc.getElementById('start-shift-btn').click();

    const beginEntries = AtcSim.game.eventLog.byKind(AtcSim.EventLog.KIND.SCENARIO)
      .filter(entry => entry.message.indexOf('Position relieved') === 0);
    expect(beginEntries).toHaveLength(1);
  });

  test('the outgoing game stops running after a reboot', () => {
    const AtcSim = loadUiRuntime();
    AtcSim.boot('tower_intro');
    skipTutorial(AtcSim);
    const first = AtcSim.game;
    first.start();
    expect(first.running).toBe(true);

    AtcSim.boot('tower_intro');
    skipTutorial(AtcSim);
    expect(first.running).toBe(false);
  });
});

describe('ATC Sim sandbox mode', () => {
  function bootAndSkip(AtcSim, scenarioId) {
    AtcSim.boot(scenarioId);
    skipTutorial(AtcSim);
  }

  test('the header button opens the sandbox screen', () => {
    const AtcSim = loadUiRuntime();
    const doc = global.document;
    bootAndSkip(AtcSim, 'tower_intro');

    doc.getElementById('sandbox-btn').click();
    expect(AtcSim.game.screen).toBe('sandbox');
  });

  test('launching reboots into a sandbox scenario with the chosen wind and density', () => {
    const AtcSim = loadUiRuntime();
    const doc = global.document;
    bootAndSkip(AtcSim, 'tower_intro');

    doc.getElementById('sandbox-btn').click();
    doc.getElementById('sandbox-wind-direction').value = '150';
    doc.getElementById('sandbox-wind-speed').value = '18';
    doc.getElementById('sandbox-density').value = 'busy';
    doc.getElementById('sandbox-launch-btn').click();
    skipTutorial(AtcSim);

    expect(AtcSim.game.scenario.id).toBe('sandbox');
    expect(AtcSim.game.scenario.wind).toEqual({ directionDeg: 150, speedKt: 18 });
    expect(AtcSim.game.scenario.traffic).toHaveLength(4);
  });

  test('cancel returns to the briefing screen without rebooting', () => {
    const AtcSim = loadUiRuntime();
    const doc = global.document;
    bootAndSkip(AtcSim, 'tower_intro');
    const game = AtcSim.game;

    doc.getElementById('sandbox-btn').click();
    doc.getElementById('sandbox-cancel-btn').click();

    expect(AtcSim.game).toBe(game); // same instance - no reboot happened
    expect(game.screen).toBe('briefing');
  });

  test('completing a sandbox shift does not touch the career record or show a debrief', () => {
    const AtcSim = loadUiRuntime();
    const doc = global.document;
    bootAndSkip(AtcSim, 'tower_intro');
    const shiftsBefore = AtcSim.game.career.shiftsFlown;

    doc.getElementById('sandbox-btn').click();
    doc.getElementById('sandbox-density').value = 'light';
    doc.getElementById('sandbox-launch-btn').click();
    skipTutorial(AtcSim);

    const game = AtcSim.game;
    game.beginShift();
    const step = game.world.config.simStepSeconds;
    for (let i = 0; i < Math.round(3 / step); i += 1) game.step(step);
    game.world.aircraft.forEach(aircraft => { aircraft.done = true; });
    for (let i = 0; i < Math.round(5 / step); i += 1) game.step(step);

    expect(game.shiftComplete).toBe(true);
    expect(game.screen).toBe('play'); // no debrief screen - evaluation: null skips it
    expect(game.career.shiftsFlown).toBe(shiftsBefore);
  });

  test('exit-sandbox-btn is hidden on the real scenario, shown in sandbox, and reboots back out', () => {
    const AtcSim = loadUiRuntime();
    const doc = global.document;
    bootAndSkip(AtcSim, 'tower_intro');
    expect(doc.getElementById('exit-sandbox-btn').hidden).toBe(true);

    doc.getElementById('sandbox-btn').click();
    doc.getElementById('sandbox-launch-btn').click();
    skipTutorial(AtcSim);
    expect(doc.getElementById('exit-sandbox-btn').hidden).toBe(false);

    doc.getElementById('exit-sandbox-btn').click();
    skipTutorial(AtcSim);
    expect(AtcSim.game.scenario.id).toBe('tower_intro');
    expect(doc.getElementById('exit-sandbox-btn').hidden).toBe(true);
  });
});
