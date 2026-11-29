const { loadRuntime, createSession, run } = require('../helpers/atcSimRuntime');

describe('ATC Sim Phase D: En Route (Center) discipline — ZRG airspace, handoffs, pilot requests & MOAs', () => {
  test('Ridgeport Center (ZRG) airspace resolves cleanly and spawns inbound high-altitude jets', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'rdg_enroute_dev_1');
    run(session, 10, 0.25);

    const ac = session.world.find('RDG701');
    expect(ac).not.toBeNull();
    expect(ac.altitudeFt).toBe(34000);
    expect(ac.speedKt).toBeGreaterThan(380);
    expect(ac.handoffState).toBe('inbound');
    expect(session.world.config.separation.incidentLateralFt).toBe(30381); // 5 NM RVSM
  });

  test('En Route handoff protocol: ACP accepts inbound traffic and HOF hands off to next sector', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'rdg_enroute_dev_1', {
      comms: { autoAcknowledge: true, readbackErrorRate: 0, halfDuplex: false, transmitDelaySeconds: 0.5 }
    });
    run(session, 10, 0.25);

    const ac = session.world.find('RDG701');
    const acp = AtcSim.Parser.parse('RDG701 ACP', session.world, null);
    expect(acp.ok).toBe(true);
    session.pipeline.issue({ aircraft: ac, instruction: acp.instruction, args: acp.args });
    run(session, 1, 0.25);
    expect(ac.handoffState).toBe('accepted');

    const hof = AtcSim.Parser.parse('RDG701 HOF', session.world, null);
    expect(hof.ok).toBe(true);
    session.pipeline.issue({ aircraft: ac, instruction: hof.instruction, args: hof.args });
    run(session, 1, 0.25);
    expect(ac.handedOff).toBe(true);
    expect(ac.handoffState).toBe('outbound');
  });

  test('Flight Level parser handles FL360 and 3-digit flight levels (360 -> 36000)', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.Parser.parseAltitude('FL360')).toBe(36000);
    expect(AtcSim.Parser.parseAltitude('fl280')).toBe(28000);
    expect(AtcSim.Parser.parseAltitude('340')).toBe(34000);
    expect(AtcSim.Parser.parseAltitude('5')).toBe(5000);
  });

  test('pilotRequest inject + APP / UNB instructions apply or decline requests and score properly', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'rdg_enroute_dev_2', {
      comms: { autoAcknowledge: true, readbackErrorRate: 0, halfDuplex: false, transmitDelaySeconds: 0.5 }
    });
    run(session, 60, 0.5);

    const ac = session.world.find('RDG710');
    expect(ac.pendingRequest).not.toBeNull();
    expect(ac.pendingRequest.kind).toBe('altitude');
    expect(ac.pendingRequest.altitudeFt).toBe(38000);

    const app = AtcSim.Parser.parse('RDG710 APP', session.world, null);
    expect(app.ok).toBe(true);
    session.pipeline.issue({ aircraft: ac, instruction: app.instruction, args: app.args });
    run(session, 1, 0.25);

    expect(ac.pendingRequest).toBeNull();
    expect(ac.targetAltitudeFt).toBe(38000);

    const report = AtcSim.Evaluation.computeShiftReport(session.world.eventLog, session.scenario, session.world);
    expect(report.metrics.requestsApproved).toBe(1);
  });

  test('moaActivate activates restricted airspace and flags penetration alerts', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'rdg_enroute_dev_3');
    run(session, 45, 0.5);

    expect(session.world.restrictedAreas).toHaveLength(1);
    const moa = session.world.restrictedAreas[0];
    expect(moa.id).toBe('VIPER');

    // Place aircraft directly inside hot MOA altitude & radius
    const ac = session.world.find('RDG721');
    ac.x = moa.x;
    ac.y = moa.y;
    ac.altitudeFt = 34000;
    run(session, 1, 0.5);

    const alerts = session.world.eventLog.byKind(session.world.log.KIND.ALERT)
      .filter(e => e.detail && e.detail.event === 'moaPenetration');
    expect(alerts).toHaveLength(1);
  });

  test('ShiftPlan routes enroute careers through all 6 registered Center scenarios', () => {
    const AtcSim = loadRuntime();
    const base = Object.assign(AtcSim.Career.defaults(), { academyComplete: true, discipline: 'enroute' });
    expect(AtcSim.ShiftPlan.currentScenarioId(base)).toBe('rdg_enroute_dev_1');
    expect(AtcSim.ShiftPlan.rosterFor('RDG', 'developmental', 'enroute')).toHaveLength(3);
    expect(AtcSim.ShiftPlan.rosterFor('RDG', 'cpc', 'enroute')).toHaveLength(3);
  });
});
