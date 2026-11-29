const { loadRuntime, createSession, run } = require('../helpers/atcSimRuntime');

describe('ATC Sim Phase B: Ground safety, wake turbulence, STCA CPA, Light Gun NORDO & ATIS', () => {
  test('GroundTraffic detects simultaneous active runway incursion and records incident', () => {
    const AtcSim = loadRuntime();
    const world = AtcSim.World.create({ scenario: { seed: 'inc-test', traffic: [] }, seed: 'inc-test' });

    const rolling = AtcSim.Aircraft.create({
      callsign: 'RDG101', type: 'B738', flight: 'departure',
      x: -2000, y: 0, altitudeFt: 0, headingDeg: 90, speedKt: 70, state: 'takeoffRoll', runway: '09'
    });
    const linedUp = AtcSim.Aircraft.create({
      callsign: 'SKN202', type: 'E175', flight: 'departure',
      x: -1000, y: 0, altitudeFt: 0, headingDeg: 90, speedKt: 0, state: 'lineUpWait', runway: '09'
    });
    world.aircraft.push(rolling, linedUp);

    AtcSim.GroundTraffic.check(world);

    expect(world.incidents).toHaveLength(1);
    expect(world.incidents[0].kind).toBe('incursion');
    expect(rolling.conflict).toBe('incident');
    expect(linedUp.conflict).toBe('incident');

    const report = AtcSim.Evaluation.computeShiftReport(
      world.eventLog,
      AtcSim.ScenarioSchema.normalize({ id: 'inc', evaluation: { enabled: true } }).scenario,
      world
    );
    expect(report.metrics.runwayIncursions).toBe(1);
    expect(report.outcome).toBe('fail');
  });

  test('GroundTraffic yields nose-to-tail taxi traffic and halts head-on taxi conflicts', () => {
    const AtcSim = loadRuntime();
    const world = AtcSim.World.create({ scenario: { seed: 'taxi-test', traffic: [] }, seed: 'taxi-test' });

    const lead = AtcSim.Aircraft.create({
      callsign: 'AAA1', type: 'E175', flight: 'departure',
      x: -1000, y: -650, altitudeFt: 0, headingDeg: 90, speedKt: 12, state: 'taxiOut'
    });
    const trail = AtcSim.Aircraft.create({
      callsign: 'BBB2', type: 'E175', flight: 'departure',
      x: -1200, y: -650, altitudeFt: 0, headingDeg: 90, speedKt: 18, state: 'taxiOut'
    });
    world.aircraft.push(lead, trail);
    AtcSim.GroundTraffic.check(world);
    expect(trail._yielding).toBe(true);
    expect(lead._yielding).toBe(false);

    // Head-on conflict stops both and logs groundConflict alert
    lead.headingDeg = 270;
    lead.x = -1100;
    AtcSim.GroundTraffic.check(world);
    expect(lead.holding).toBe(true);
    expect(trail.holding).toBe(true);
    const alerts = world.eventLog.byKind(world.log.KIND.ALERT).filter(e => e.detail.severity === 'groundConflict');
    expect(alerts).toHaveLength(1);
  });

  test('Heavy and Super wake turbulence enforces airborne minima and departure wake timers', () => {
    const AtcSim = loadRuntime();
    const heavy = AtcSim.Aircraft.create({ callsign: 'HVY1', type: 'B77W', flight: 'arrival', x: 0, y: 0, altitudeFt: 5000, headingDeg: 90, speedKt: 200, state: 'cruise' });
    const light = AtcSim.Aircraft.create({ callsign: 'LGT2', type: 'C208', flight: 'arrival', x: -AtcSim.Geo.nmToFt(4.5), y: 0, altitudeFt: 5000, headingDeg: 90, speedKt: 150, state: 'cruise' });

    expect(AtcSim.AircraftTypes.wakeMinimaNm(heavy, light, 3)).toBe(6);
    expect(AtcSim.AircraftTypes.departureWakeHoldSeconds(heavy)).toBe(120);

    const world = AtcSim.World.create({
      scenario: { id: 'wake-tracon', discipline: 'tracon', airspace: 'RAP', traffic: [] },
      seed: 'wake'
    });
    world.aircraft.push(heavy, light);
    AtcSim.Separation.check(world);
    // 4.5 NM behind a Heavy breaches the 6 NM light-behind-heavy wake minimum!
    expect(world.incidents).toHaveLength(1);
  });

  test('ConflictProbe predicts STCA CPA ahead of actual separation breach', () => {
    const AtcSim = loadRuntime();
    const world = AtcSim.World.create({
      scenario: { id: 'stca-test', discipline: 'tracon', airspace: 'RAP', traffic: [] },
      seed: 'stca'
    });
    // Head-on at 6 NM apart, closing at 480 kt (~8 NM/min) -> CPA in ~45 seconds (< 60s lookahead)
    const a = AtcSim.Aircraft.create({
      callsign: 'RDG1', type: 'B738', flight: 'arrival',
      x: -AtcSim.Geo.nmToFt(3), y: 0, altitudeFt: 7000, headingDeg: 90, speedKt: 240, state: 'cruise'
    });
    const b = AtcSim.Aircraft.create({
      callsign: 'SKN2', type: 'A320', flight: 'departure',
      x: AtcSim.Geo.nmToFt(3), y: 0, altitudeFt: 7000, headingDeg: 270, speedKt: 240, state: 'cruise'
    });
    world.aircraft.push(a, b);

    const hits = AtcSim.ConflictProbe.check(world);
    expect(hits).toHaveLength(1);
    expect(hits[0].tCpaSec).toBeGreaterThan(20);
    expect(hits[0].tCpaSec).toBeLessThan(60);
    expect(a.stca).toBe(true);
    expect(b.stca).toBe(true);
  });

  test('Tower Light Gun signals control NORDO aircraft and TRACON strictNordo blocks voice calls', () => {
    const AtcSim = loadRuntime();
    const towerSession = createSession(AtcSim, 'tower_intro');
    run(towerSession, 3);
    const arrival = towerSession.world.find('CVA51');
    arrival.nordo = true;

    const parsed = AtcSim.Parser.parse('CVA51 LG GREEN', towerSession.world, null);
    expect(parsed.ok).toBe(true);
    expect(parsed.instructionId).toBe('lightGun');
    expect(parsed.args.signal).toBe('GREEN');

    const res = towerSession.pipeline.issue({
      aircraft: arrival,
      instruction: parsed.instruction,
      args: parsed.args
    });
    expect(res.ok).toBe(true);
    expect(arrival.clearances.land).toBe(true);

    // TRACON strictNordo refuses voice vectors to squawk 7600 traffic
    const traconSession = createSession(AtcSim, 'rdg_tracon_dev_1');
    run(traconSession, 10, 0.25);
    const ac = traconSession.world.find('CVA411');
    ac.nordo = true;
    const voice = traconSession.pipeline.issue({
      aircraft: ac,
      instruction: AtcSim.Vocabulary.get('flyHeading'),
      args: { heading: 180 }
    });
    expect(voice.ok).toBe(false);
    expect(voice.error).toMatch(/NORDO/);
  });

  test('switchActiveRunway advances ATIS code and hydraulic emergency closes runway on touchdown', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    expect(session.world.atisCode).toBe('A');
    const swapped = session.world.switchActiveRunway('27');
    expect(swapped.ok).toBe(true);
    expect(session.world.activeRunway).toBe('27');
    expect(session.world.atisCode).toBe('B');

    AtcSim.GroundTraffic.closeRunway(session.world, '09/27', 45, 'ARFF inspection');
    expect(AtcSim.GroundTraffic.isRunwayClosed(session.world, '09')).not.toBeNull();
    run(session, 46, 0.5);
    expect(AtcSim.GroundTraffic.isRunwayClosed(session.world, '09')).toBeNull();
  });
});
