const { loadUiRuntime } = require('../helpers/atcSimRuntime');

// The shift never used to announce it was over - both departures could take off and the arrival
// could land and taxi to its gate, and nothing acknowledged it. Fixed by (a) actually marking an
// arrived aircraft done a short while after it reaches the gate (aircraft.js), and (b) game.js
// noticing once there is genuinely nothing left to do and saying so once.

function fastForward(game, seconds) {
  const step = game.world.config.simStepSeconds;
  const steps = Math.round(seconds / step);
  for (let i = 0; i < steps; i += 1) game.step(step);
}

// Steps until `predicate()` is true or `maxSeconds` runs out - taxi time depends on gate/route
// distance, not a number worth hard-coding and re-deriving here.
function fastForwardUntil(game, maxSeconds, predicate) {
  const step = game.world.config.simStepSeconds;
  const steps = Math.round(maxSeconds / step);
  for (let i = 0; i < steps; i += 1) {
    if (predicate()) return true;
    game.step(step);
  }
  return predicate();
}

// game.js now persists a career record as a side effect of checkShiftComplete() (Phase 4), and
// jsdom's localStorage is shared for the whole test file, not reset per test - clearing the key
// before every test keeps each test's career independent of run order, mirroring
// AtcSim.tutorial.test.js's existing beforeEach for its own storage key.
beforeEach(() => {
  try {
    global.localStorage.removeItem('atc_sim:save:v1');
  } catch (error) {
    // Nothing to clear.
  }
});

function boot() {
  const AtcSim = loadUiRuntime();
  const doc = global.document;
  const game = AtcSim.createGame(doc, { scenarioId: 'tower_intro' });
  game.beginShift();
  return { AtcSim, doc, game };
}

describe('ATC Sim shift completion', () => {
  test('never fires while there is still traffic to work or spawn', () => {
    const { game } = boot();
    fastForward(game, 3); // all three of tower_intro's aircraft are now on frequency, untouched
    expect(game.shiftComplete).toBe(false);
  });

  test('fires once, with a log entry and a toast, once all traffic has been handled', () => {
    const { AtcSim, game } = boot();
    fastForward(game, 3);

    // Waits for the real state (rather than guessing a duration) before issuing the clearance
    // that only applies once an aircraft is actually holding short.
    function taxiOutAndDepart(callsign) {
      game.issue({
        aircraft: game.world.find(callsign),
        instruction: AtcSim.Vocabulary.get('taxi'),
        args: { runway: '09' }
      });
      const reachedHoldShort = fastForwardUntil(game, 300, () => {
        const aircraft = game.world.find(callsign);
        return !!aircraft && aircraft.state === 'holdingShort';
      });
      expect(reachedHoldShort).toBe(true);

      const result = game.issue({
        aircraft: game.world.find(callsign),
        instruction: AtcSim.Vocabulary.get('clearedForTakeoff'),
        args: {}
      });
      expect(result.ok).toBe(true);
    }

    game.issue({
      aircraft: game.world.find('CVA51'),
      instruction: AtcSim.Vocabulary.get('clearedToLand'),
      args: { runway: '09' }
    });
    taxiOutAndDepart('RDG412');
    // SKN206 spawns at t=25; it is on frequency well before RDG412 finishes taxiing.
    taxiOutAndDepart('SKN206');

    // Enough real headroom for both departures to clear the handoff range and CVA51 to sit out
    // its gate dwell and be swept up - this is deliberately generous, not tuned to the minimum.
    fastForward(game, 900);

    expect(game.world.aircraft).toHaveLength(0);
    expect(game.shiftComplete).toBe(true);

    const entries = game.eventLog.byKind(AtcSim.EventLog.KIND.SCENARIO);
    const completion = entries.find(entry => entry.message.indexOf('Shift complete') === 0);
    expect(completion).toBeDefined();
    expect(completion.detail.reason).toBe('trafficExhausted');

    // Firing is a one-time thing, not something that keeps re-logging every tick after.
    fastForward(game, 30);
    const completionsAfter = game.eventLog.byKind(AtcSim.EventLog.KIND.SCENARIO)
      .filter(entry => entry.message.indexOf('Shift complete') === 0);
    expect(completionsAfter).toHaveLength(1);
  });

  test('a time-boxed scenario completes on its duration, independent of traffic', () => {
    const AtcSim = loadUiRuntime();
    AtcSim.Scenarios.register(Object.assign({}, AtcSim.Scenarios.get('tower_intro'), {
      id: 'tower_intro_timeboxed',
      durationSeconds: 30
    }));
    const doc = global.document;
    const game = AtcSim.createGame(doc, { scenarioId: 'tower_intro_timeboxed' });
    game.beginShift();

    fastForward(game, 29);
    expect(game.shiftComplete).toBe(false);

    fastForward(game, 2);
    expect(game.shiftComplete).toBe(true);
    // Traffic is very much still on frequency - this is the duration path, not the other one.
    expect(game.world.aircraft.length).toBeGreaterThan(0);

    const entries = game.eventLog.byKind(AtcSim.EventLog.KIND.SCENARIO);
    const completion = entries.find(entry => entry.message.indexOf('Shift complete') === 0);
    expect(completion.detail.reason).toBe('duration');
  });

  test('a scenario with evaluation enabled navigates to the debrief screen on completion', () => {
    const { AtcSim, doc, game } = boot();
    fastForward(game, 3);

    function fastForwardUntilState(callsign, state, maxSeconds) {
      const step = game.world.config.simStepSeconds;
      const steps = Math.round(maxSeconds / step);
      for (let i = 0; i < steps; i += 1) {
        const aircraft = game.world.find(callsign);
        if (aircraft && aircraft.state === state) return true;
        game.step(step);
      }
      return false;
    }

    // tower_intro ships with evaluation.enabled: true (see scenarios/tower_intro.js) - the
    // fixture the other tests in this file already drive is itself the opted-in case.
    game.issue({
      aircraft: game.world.find('CVA51'),
      instruction: AtcSim.Vocabulary.get('clearedToLand'),
      args: { runway: '09' }
    });

    game.issue({
      aircraft: game.world.find('RDG412'),
      instruction: AtcSim.Vocabulary.get('taxi'),
      args: { runway: '09' }
    });
    fastForwardUntilState('RDG412', 'holdingShort', 300);
    game.issue({
      aircraft: game.world.find('RDG412'),
      instruction: AtcSim.Vocabulary.get('clearedForTakeoff'),
      args: {}
    });

    fastForward(game, 25);
    game.issue({
      aircraft: game.world.find('SKN206'),
      instruction: AtcSim.Vocabulary.get('taxi'),
      args: { runway: '09' }
    });
    fastForwardUntilState('SKN206', 'holdingShort', 300);
    game.issue({
      aircraft: game.world.find('SKN206'),
      instruction: AtcSim.Vocabulary.get('clearedForTakeoff'),
      args: {}
    });

    fastForward(game, 900);

    expect(game.shiftComplete).toBe(true);
    expect(game.screen).toBe('debrief');
    expect(game.debriefReport).not.toBeNull();
    expect(['pass', 'marginal', 'fail']).toContain(game.debriefReport.outcome);
    expect(doc.getElementById('debrief-screen').classList.contains('visible')).toBe(true);
    expect(doc.getElementById('briefing-screen').classList.contains('visible')).toBe(false);

    // The career record picked up this shift and persisted - a fresh game (and thus a fresh
    // AtcSim.Career.load() call) on the same storage sees it too, not just this game instance.
    expect(game.career.shiftsFlown).toBe(1);
    const reloaded = AtcSim.Career.load(global);
    expect(reloaded.shiftsFlown).toBe(1);
  });

  test('a scenario with no evaluation still just toasts, not the debrief screen', () => {
    const AtcSim = loadUiRuntime();
    AtcSim.Scenarios.register(Object.assign({}, AtcSim.Scenarios.get('tower_intro'), {
      id: 'tower_intro_no_eval',
      // Time-boxed rather than "run until traffic is done" - this test never taxis anything out,
      // it only cares whether the no-evaluation path still completes the old way.
      durationSeconds: 30,
      evaluation: null
    }));
    const doc = global.document;
    const game = AtcSim.createGame(doc, { scenarioId: 'tower_intro_no_eval' });
    game.beginShift();

    fastForward(game, 31);

    expect(game.shiftComplete).toBe(true);
    expect(game.screen).toBe('play');
    expect(game.debriefReport).toBeUndefined();
  });
});
