const { loadUiRuntime } = require('../helpers/atcSimRuntime');

// The pending read-back review panel (hud.js's renderReadbacks) and game.reviewReadback, which
// together are the whole Academy Stage B mechanic (design doc S4): a wrong read-back has to
// actually reach a real UI control the player can accept or challenge, not just the pipeline
// functions the headless AtcSim.commands.test.js suite drives directly.

function boot(AtcSim, configOverride) {
  const doc = global.document;
  const scenario = AtcSim.Scenarios.get('tower_intro');
  if (configOverride) {
    AtcSim.Scenarios.register(Object.assign({}, scenario, {
      id: 'tower_intro_erroring',
      config: Object.assign({}, scenario.config, configOverride)
    }));
  }
  const game = AtcSim.createGame(doc, { scenarioId: configOverride ? 'tower_intro_erroring' : 'tower_intro' });
  AtcSim.Input.wireControls(doc, game, null);
  game.renderBriefing();
  game.showScreen('briefing');
  return { doc, game };
}

function fastForward(game, seconds) {
  const step = game.world.config.simStepSeconds;
  const steps = Math.round(seconds / step);
  for (let i = 0; i < steps; i += 1) game.step(step);
}

describe('ATC Sim read-back review panel', () => {
  test('a pending read-back appears in the panel and can be accepted via game.reviewReadback', () => {
    const AtcSim = loadUiRuntime();
    const { doc, game } = boot(AtcSim, {
      comms: { transmitDelaySeconds: 1.1, readbackErrorRate: 1, autoAcknowledge: false, logLimit: 80 }
    });
    game.beginShift();
    fastForward(game, 3); // all of tower_intro's traffic is now on frequency

    const aircraft = game.world.find('CVA51');
    const result = game.issue({
      aircraft,
      instruction: AtcSim.Vocabulary.get('flyHeading'),
      args: { heading: 90 }
    });
    fastForward(game, 1.3);
    game.hud.update();

    expect(game.pipeline.pending()).toHaveLength(1);
    expect(doc.querySelectorAll('.readback-card').length).toBe(1);

    const wrongHeading = result.transmission.readbackArgs.heading;
    const outcome = game.reviewReadback(result.transmission.id, 'accept');
    expect(outcome.ok).toBe(true);
    expect(game.world.find('CVA51').targetHeading).toBe(wrongHeading);
    expect(game.pipeline.pending()).toHaveLength(0);
  });

  test('challenging via game.reviewReadback reissues the instruction and clears the panel', () => {
    const AtcSim = loadUiRuntime();
    const { doc, game } = boot(AtcSim, {
      comms: { transmitDelaySeconds: 1.1, readbackErrorRate: 1, autoAcknowledge: false, logLimit: 80 }
    });
    game.beginShift();
    fastForward(game, 3); // all of tower_intro's traffic is now on frequency

    const aircraft = game.world.find('CVA51');
    const result = game.issue({
      aircraft,
      instruction: AtcSim.Vocabulary.get('flyHeading'),
      args: { heading: 90 }
    });
    fastForward(game, 1.3);
    game.hud.update();

    const originalId = result.transmission.id;
    const outcome = game.reviewReadback(originalId, 'challenge');
    expect(outcome.ok).toBe(true);

    // The correction re-enters the pipeline as a fresh transmission - it needs its own
    // transmit delay to pay out before it, too, reaches AWAITING_REVIEW.
    fastForward(game, 1.3);
    game.hud.update();

    const pending = game.pipeline.pending();
    expect(pending.find(item => item.id === originalId)).toBeUndefined();
    expect(pending.length).toBe(1);
    expect(doc.querySelectorAll('.readback-card').length).toBe(1);
  });

  test('with no pending read-backs the panel shows the empty hint', () => {
    const AtcSim = loadUiRuntime();
    const { doc, game } = boot(AtcSim);
    game.beginShift();
    game.hud.update();

    expect(doc.querySelectorAll('.readback-card').length).toBe(0);
    expect(doc.querySelector('#readback-panel .panel-hint')).not.toBeNull();
  });
});
