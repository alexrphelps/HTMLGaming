const { loadUiRuntime } = require('../helpers/atcSimRuntime');

// The incident-review screen (js/ui/incidentReview.js), reachable from the debrief screen only
// when a shift actually had a loss of separation - a curated readout of pipeline.history()/the
// event log around the incident, not a re-simulated replay. Manufactures a real conflict via
// AtcSim.Separation.check directly (already covered in depth by AtcSim.separation.test.js) rather
// than choreographing one through typed instructions.

function boot() {
  const AtcSim = loadUiRuntime();
  const doc = global.document;
  const game = AtcSim.createGame(doc, { scenarioId: 'tower_intro' });
  AtcSim.Input.wireControls(doc, game, null);
  game.renderBriefing();
  game.showScreen('briefing');
  return { AtcSim, doc, game };
}

function fastForward(game, seconds) {
  const step = game.world.config.simStepSeconds;
  const steps = Math.round(seconds / step);
  for (let i = 0; i < steps; i += 1) game.step(step);
}

function fakeReport(overrides) {
  return Object.assign({
    outcome: 'pass',
    scores: { safety: 100, efficiency: 100, professionalism: 100, overall: 100 },
    metrics: {
      instructionsIssued: 0, readbacksCaught: 0, readbacksMissed: 0, rejections: 0, goArounds: 0,
      handoffsCompleted: 0, arrivalsLanded: 0, nearMisses: 0, lossesOfSeparation: 0
    }
  }, overrides);
}

describe('ATC Sim incident review screen', () => {
  test('the review button is hidden when the shift had no loss of separation', () => {
    const { doc, game } = boot();
    game.debrief.render(fakeReport());
    expect(doc.getElementById('debrief-review-incident-btn').hidden).toBe(true);
  });

  test('the review button appears, opens the incident screen, and renders a real timeline', () => {
    const { AtcSim, doc, game } = boot();
    game.beginShift();
    fastForward(game, 3);

    // Manufacture a real conflict - two aircraft placed into the incident box - and issue one
    // instruction beforehand so the timeline has something from pipeline.history() to show.
    game.issue({
      aircraft: game.world.find('CVA51'),
      instruction: AtcSim.Vocabulary.get('flyHeading'),
      args: { heading: 90 }
    });
    fastForward(game, 1.3);

    const a = game.world.find('RDG412');
    a.state = 'cruise';
    a.domain = 'air';
    a.x = 0; a.y = 0; a.altitudeFt = 5000;
    const b = game.world.find('SKN206') || game.world.spawn({ callsign: 'SKN206', type: 'CRJ7', flight: 'departure' });
    b.state = 'cruise';
    b.domain = 'air';
    b.x = 800; b.y = 0; b.altitudeFt = 5100;

    AtcSim.Separation.check(game.world);
    expect(game.world.incidents.length).toBe(1);

    const report = fakeReport({
      outcome: 'fail',
      metrics: Object.assign(fakeReport().metrics, { lossesOfSeparation: 1 })
    });
    game.debriefReport = report;
    game.debrief.render(report);
    game.showScreen('debrief');

    expect(doc.getElementById('debrief-review-incident-btn').hidden).toBe(false);

    doc.getElementById('debrief-review-incident-btn').click();
    expect(game.screen).toBe('incident');

    const timeline = doc.getElementById('incident-timeline');
    expect(timeline.textContent).toContain('RDG412');
    expect(timeline.textContent).toContain('800ft lateral');

    doc.getElementById('incident-close-btn').click();
    expect(game.screen).toBe('debrief');
  });
});
