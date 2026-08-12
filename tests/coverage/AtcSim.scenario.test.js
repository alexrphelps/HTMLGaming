const { loadRuntime, createSession, run } = require('../helpers/atcSimRuntime');

describe('ATC Sim scenario schema', () => {
  const AtcSim = loadRuntime();
  const Schema = AtcSim.ScenarioSchema;

  test('fills in every field for an empty scenario', () => {
    const { scenario } = Schema.normalize({});
    expect(scenario.schemaVersion).toBe(Schema.SCHEMA_VERSION);
    expect(scenario.discipline).toBe('tower');
    expect(scenario.tier).toBe('academy');
    expect(scenario.traffic).toEqual([]);
    expect(scenario.injects).toEqual([]);
    expect(scenario.briefing.objectives).toEqual([]);
    expect(scenario.wind).toEqual({ directionDeg: 90, speedKt: 8 });
  });

  test('keeps supplied values and merges nested blocks', () => {
    const { scenario } = Schema.normalize({
      id: 'custom',
      title: 'Custom',
      wind: { speedKt: 22 },
      briefing: { summary: 'Busy.' }
    });
    expect(scenario.id).toBe('custom');
    expect(scenario.wind.speedKt).toBe(22);
    // Merged, not replaced.
    expect(scenario.wind.directionDeg).toBe(90);
    expect(scenario.briefing.summary).toBe('Busy.');
    expect(scenario.briefing.objectives).toEqual([]);
  });

  test('reports problems instead of throwing, and falls back to something playable', () => {
    const { scenario, problems } = Schema.normalize({
      discipline: 'seaplane',
      tier: 'wizard',
      activeRunway: '36'
    });
    expect(scenario.discipline).toBe('tower');
    expect(scenario.tier).toBe('academy');
    expect(scenario.activeRunway).toBe('09');
    expect(problems).toHaveLength(3);
  });

  test('flags duplicate callsigns, unknown gates and unknown types', () => {
    const { scenario, problems } = Schema.normalize({
      traffic: [
        { callsign: 'AAA1', type: 'E175', gate: 'G1' },
        { callsign: 'AAA1', type: 'NOPE', gate: 'G99' }
      ]
    });
    expect(problems.join(' ')).toMatch(/duplicate callsign AAA1/);
    expect(problems.join(' ')).toMatch(/unknown gate G99/);
    expect(problems.join(' ')).toMatch(/unknown type NOPE/);
    expect(scenario.traffic[1].gate).toBeNull();
  });

  test('normalizes traffic entries and defaults the flight direction', () => {
    const { scenario } = Schema.normalize({
      traffic: [{ callsign: 'bbb2' }, { callsign: 'CCC3', flight: 'arrival', spawnAt: '45' }]
    });
    expect(scenario.traffic[0].callsign).toBe('BBB2');
    expect(scenario.traffic[0].flight).toBe('departure');
    expect(scenario.traffic[0].type).toBe('E175');
    expect(scenario.traffic[0].spawnAt).toBe(0);
    expect(scenario.traffic[1].flight).toBe('arrival');
    expect(scenario.traffic[1].spawnAt).toBe(45);
  });

  test('injects get an id and start unfired - the Section 8 complication hook', () => {
    const { scenario } = Schema.normalize({
      injects: [{ at: 120, type: 'weather', payload: { crosswindKt: 18 } }]
    });
    expect(scenario.injects[0].id).toBe('inject-0');
    expect(scenario.injects[0].fired).toBe(false);
    expect(scenario.injects[0].payload.crosswindKt).toBe(18);
  });

  test('round-trips through JSON, which is what scenario sharing will use', () => {
    const original = AtcSim.Scenarios.get('tower_intro');
    const restored = Schema.deserialize(Schema.serialize(original));
    expect(restored.problems).toEqual([]);
    expect(restored.scenario).toEqual(Schema.normalize(original).scenario);
  });

  test('bad JSON is reported rather than thrown', () => {
    const result = Schema.deserialize('{ not json');
    expect(result.scenario).toBeNull();
    expect(result.problems[0]).toMatch(/not valid JSON/);
  });
});

describe('ATC Sim tower_intro scenario', () => {
  const AtcSim = loadRuntime();

  test('is registered and loads without problems', () => {
    const scenario = AtcSim.Scenarios.get('tower_intro');
    expect(scenario).not.toBeNull();
    expect(AtcSim.ScenarioSchema.normalize(scenario).problems).toEqual([]);
  });

  test('describes the shift the player is about to work', () => {
    const scenario = AtcSim.Scenarios.get('tower_intro');
    expect(scenario.discipline).toBe('tower');
    expect(scenario.airport).toBe('RDG');
    expect(scenario.activeRunway).toBe('09');
    expect(scenario.briefing.summary.length).toBeGreaterThan(20);
    expect(scenario.briefing.objectives.length).toBeGreaterThan(0);
  });

  test('carries one arrival and two departures', () => {
    const scenario = AtcSim.Scenarios.get('tower_intro');
    const arrivals = scenario.traffic.filter(entry => entry.flight === 'arrival');
    const departures = scenario.traffic.filter(entry => entry.flight === 'departure');
    expect(arrivals.map(entry => entry.callsign)).toEqual(['CVA51']);
    expect(departures.map(entry => entry.callsign).sort()).toEqual(['RDG412', 'SKN206']);
  });
});

describe('ATC Sim world spawning', () => {
  test('spawns traffic at its scheduled time, but a spawnAt: 0 gate departure is present from the start', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');

    // RDG412 is scheduled at spawnAt: 0, so World.create() already spawned it - a shift never
    // opens on an empty ramp with a gate departure that pops in a moment later.
    expect(session.world.aircraft.map(item => item.callsign)).toEqual(['RDG412']);

    run(session, 1);
    // CVA51 (spawnAt: 2) and SKN206 (spawnAt: 25) have not spawned yet.
    expect(session.world.aircraft.map(item => item.callsign)).toEqual(['RDG412']);

    run(session, 3);
    expect(session.world.aircraft.map(item => item.callsign).sort()).toEqual(['CVA51', 'RDG412']);

    run(session, 25);
    expect(session.world.aircraft).toHaveLength(3);
  });

  test('departures start parked at their gate facing the ramp exit', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);

    const aircraft = session.world.find('RDG412');
    const gate = AtcSim.Airports.getNode(session.world.airport, 'G2');
    expect(aircraft.state).toBe('parked');
    expect(aircraft.x).toBeCloseTo(gate.x, 6);
    expect(aircraft.y).toBeCloseTo(gate.y, 6);
    expect(aircraft.altitudeFt).toBe(0);
    expect(aircraft.speedKt).toBe(0);
  });

  test('arrivals start established on final at the briefed distance and glideslope', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);

    const aircraft = session.world.find('CVA51');
    const end = AtcSim.Airports.getRunwayEnd(session.world.airport, '09');
    const offset = AtcSim.Geo.trackOffset(
      end.threshold.x, end.threshold.y, end.heading, aircraft.x, aircraft.y
    );

    expect(aircraft.state).toBe('approach');
    expect(aircraft.headingDeg).toBeCloseTo(90, 6);
    // Roughly 2.6 nm short of the threshold, on the centreline.
    expect(AtcSim.Geo.ftToNm(-offset.along)).toBeGreaterThan(2.2);
    expect(Math.abs(offset.cross)).toBeLessThan(50);
    // A 3-degree glideslope at that range is a few hundred feet up.
    expect(aircraft.altitudeFt).toBeGreaterThan(500);
    expect(aircraft.altitudeFt).toBeLessThan(1200);
  });

  test('finds aircraft by callsign and by position', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);

    const aircraft = session.world.find('rdg412');
    expect(aircraft).not.toBeNull();
    expect(session.world.findNear(aircraft.x + 40, aircraft.y, 200)).toBe(aircraft);
    expect(session.world.findNear(aircraft.x + 5000, aircraft.y, 200)).toBeNull();
  });

  test('scenario config overrides layer on top of the defaults without mutating them', () => {
    const AtcSim = loadRuntime();
    const merged = AtcSim.World.mergeConfig(AtcSim.CONFIG, {
      comms: { readbackErrorRate: 0.5 }
    });
    expect(merged.comms.readbackErrorRate).toBe(0.5);
    // Other keys in the same section survive, and the base object is untouched.
    expect(merged.comms.transmitDelaySeconds).toBe(AtcSim.CONFIG.comms.transmitDelaySeconds);
    expect(AtcSim.CONFIG.comms.readbackErrorRate).toBe(0);
  });

  test('reports which aircraft are physically on the runway', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    expect(session.world.runwayOccupants('09')).toEqual([]);

    const aircraft = session.world.find('RDG412');
    aircraft.x = 0;
    aircraft.y = 0;
    aircraft.altitudeFt = 0;
    expect(session.world.runwayOccupants('09').map(item => item.callsign)).toEqual(['RDG412']);
  });
});

describe('ATC Sim event log', () => {
  test('stamps entries with sim time and keeps them in order', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 30);

    const entries = session.world.eventLog.entries;
    expect(entries.length).toBeGreaterThan(0);
    for (let i = 1; i < entries.length; i += 1) {
      expect(entries[i].id).toBeGreaterThan(entries[i - 1].id);
      expect(entries[i].time).toBeGreaterThanOrEqual(entries[i - 1].time);
    }
  });

  test('records the spawn of every aircraft', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 30);

    const spawns = session.world.eventLog
      .byKind(AtcSim.EventLog.KIND.FLIGHT)
      .filter(entry => entry.detail && entry.detail.event === 'spawn');
    expect(spawns.map(entry => entry.detail.callsign).sort())
      .toEqual(['CVA51', 'RDG412', 'SKN206']);
  });

  test('trims to its limit when one is set', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 3 });
    for (let i = 0; i < 10; i += 1) log.push(AtcSim.EventLog.KIND.NOTE, 'entry ' + i);
    expect(log.length).toBe(3);
    expect(log.entries[2].message).toBe('entry 9');
  });
});
