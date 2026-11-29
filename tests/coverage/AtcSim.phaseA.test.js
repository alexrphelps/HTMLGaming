const { loadRuntime, loadUiRuntime, createSession, run } = require('../helpers/atcSimRuntime');

describe('ATC Sim Phase A: TRACON scoring, sequencing, hear-back timer & multi-airport fixes', () => {
  test('TRACON arrival handoffs count toward efficiency and pass cleanly', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    for (let i = 0; i < 4; i += 1) {
      log.push(AtcSim.EventLog.KIND.FLIGHT, 'switched to tower', {
        event: 'handoffToTower', verdict: i === 0 ? 'lead' : 'good', inTrailSeconds: i === 0 ? null : 110
      });
    }
    const scenario = AtcSim.Scenarios.get('rdg_tracon_dev_1');
    const report = AtcSim.Evaluation.computeShiftReport(log, scenario, null);

    expect(report.metrics.handoffsToTower).toBe(4);
    expect(report.scores.efficiency).toBe(100);
    expect(report.scores.safety).toBe(100);
    expect(report.outcome).toBe('pass');
  });

  test('missed tower handoffs, tight/loose merges, and weather penetrations are scored', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'a1', { event: 'handoffToTower', verdict: 'lead' });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'a2', { event: 'handoffToTower', verdict: 'tight' });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'a3', { event: 'handoffToTower', verdict: 'loose' });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'a4', { event: 'missedTowerHandoff' });
    log.push(AtcSim.EventLog.KIND.ALERT, 'wx', { severity: 'weather' });

    const scenario = AtcSim.Scenarios.get('rdg_tracon_dev_1');
    const report = AtcSim.Evaluation.computeShiftReport(log, scenario, null);

    expect(report.metrics.tightSpacings).toBe(1);
    expect(report.metrics.looseSpacings).toBe(1);
    expect(report.metrics.missedTowerHandoffs).toBe(1);
    expect(report.metrics.weatherPenetrations).toBe(1);
    expect(report.scores.safety).toBe(100 - 25 - 8 - 10);
    expect(report.scores.efficiency).toBe(75 - 3);
  });

  test('Sequencing.sequenceList computes ordered arrival sequence and verdicts', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'rdg_tracon_dev_1');
    run(session, 160, 0.25);

    const list = AtcSim.Sequencing.sequenceList(session.world);
    expect(list.length).toBeGreaterThanOrEqual(2);
    expect(list[0].sequence).toBe(1);
    expect(list[0].verdict).toBe('lead');
    expect(list[1].sequence).toBe(2);
    expect(list[1].etaSeconds).toBeGreaterThanOrEqual(list[0].etaSeconds);
  });

  test('career developmental/cpc tiers automatically enable timed hear-back review and half-duplex', () => {
    const AtcSim = loadRuntime();
    const devSession = createSession(AtcSim, 'rdg_tower_dev_1');
    expect(devSession.world.config.comms.readbackErrorRate).toBeGreaterThan(0);
    expect(devSession.world.config.comms.autoAcknowledge).toBe(false);
    expect(devSession.world.config.comms.reviewWindowSeconds).toBeGreaterThan(0);
    expect(devSession.world.config.comms.halfDuplex).toBe(true);

    // Academy baseline remains auto-acknowledged and zero-error for onboarding/tests
    const academySession = createSession(AtcSim, 'tower_intro');
    expect(academySession.world.config.comms.readbackErrorRate).toBe(0);
    expect(academySession.world.config.comms.autoAcknowledge).toBe(true);
  });

  test('timed hear-back auto-executes after reviewWindowSeconds unless challenged', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro', {
      comms: {
        transmitDelaySeconds: 1.0,
        readbackErrorRate: 0,
        autoAcknowledge: false,
        reviewWindowSeconds: 4.0,
        halfDuplex: true,
        logLimit: 80
      }
    });
    run(session, 3);
    const ac = session.world.find('CVA51');
    session.pipeline.issue({
      aircraft: ac,
      instruction: AtcSim.Vocabulary.get('flyHeading'),
      args: { heading: 120 }
    });

    run(session, 1.5);
    expect(session.pipeline.pending()).toHaveLength(1);
    expect(ac.targetHeading).not.toBe(120);

    // After the 4s hear-back window elapses, it auto-executes cleanly
    run(session, 4.2);
    expect(session.pipeline.pending()).toHaveLength(0);
    expect(ac.targetHeading).toBe(120);
  });

  test('half-duplex queues simultaneous transmissions sequentially', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro', {
      comms: {
        transmitDelaySeconds: 1.5,
        readbackErrorRate: 0,
        autoAcknowledge: true,
        halfDuplex: true,
        logLimit: 80
      }
    });
    run(session, 3);
    const r1 = session.pipeline.issue({
      aircraft: session.world.find('RDG412'),
      instruction: AtcSim.Vocabulary.get('taxi'),
      args: { runway: '09' }
    });
    const r2 = session.pipeline.issue({
      aircraft: session.world.find('CVA51'),
      instruction: AtcSim.Vocabulary.get('clearedToLand'),
      args: { runway: '09' }
    });
    expect(r2.transmission.transmitStartAt).toBeCloseTo(r1.transmission.readyAt, 5);
    expect(r2.transmission.readyAt).toBeCloseTo(r1.transmission.readyAt + 1.5, 5);
  });

  test('TRACON parser accepts satellite airport runways (CDR 05, MVL 18)', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'rdg_tracon_cpc_4');
    run(session, 230, 0.25);

    const parsed = AtcSim.Parser.parse('CDR31 CA 05', session.world, null);
    expect(parsed.ok).toBe(true);
    expect(parsed.args.runway).toBe('05');
  });

  test('Meridian Metro parked departures orient toward their nearest ramp and taxiway M speaks Mike', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'mmt_tower_cpc_1');
    const dep = session.world.aircraft.find(a => a.state === 'parked');
    expect(dep).toBeTruthy();
    const airport = session.world.airport;
    const gate = AtcSim.Airports.getNode(airport, dep.assignedGate);
    const ramp = AtcSim.Airports.nearestNode(airport, gate.x, gate.y, ['ramp']);
    const expectedHdg = AtcSim.Geo.bearing(gate.x, gate.y, ramp.x, ramp.y);
    expect(dep.headingDeg).toBeCloseTo(expectedHdg, 1);

    const routeText = AtcSim.Airports.describeRoute(airport, ['M1', 'M2']);
    expect(routeText).toBe('Mike');
  });

  test('TRACON HUD renders the arrival sequence panel', () => {
    const AtcSim = loadUiRuntime();
    const game = AtcSim.createGame(global.document, { scenarioId: 'rdg_tracon_dev_1' });
    game.beginShift();
    for (let i = 0; i < 600; i += 1) game.step(0.25);
    game.hud.update();

    const panel = global.document.getElementById('sequence-panel');
    expect(panel.hidden).toBe(false);
    expect(panel.querySelectorAll('.sequence-row').length).toBeGreaterThanOrEqual(2);
  });
});
