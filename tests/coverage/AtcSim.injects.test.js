const { loadRuntime } = require('../helpers/atcSimRuntime');

// The generic inject-firing engine (js/scenarios/injects.js + js/sim/world.js's
// loadInjects/processInjects) - Section 8's complication hooks, fired at the right sim time
// regardless of declaration order, tolerant of an unknown type. No randomness is involved
// anywhere in this file - firing is pure "has simTime reached `.at` yet".

function worldWithInjects(AtcSim, injects) {
  const scenario = { seed: 'injects-test', traffic: [], injects };
  return AtcSim.World.create({ scenario, seed: scenario.seed });
}

describe('ATC Sim inject-firing engine', () => {
  test('an inject fires exactly once, at or after its scheduled time', () => {
    const AtcSim = loadRuntime();
    let fireCount = 0;
    AtcSim.Injects.register('test.count', () => { fireCount += 1; });
    const world = worldWithInjects(AtcSim, [{ id: 'a', at: 5, type: 'test.count', payload: {} }]);

    world.step(1);
    expect(world.injects[0].fired).toBe(false);
    expect(fireCount).toBe(0);

    for (let i = 0; i < 5; i += 1) world.step(1);
    expect(world.injects[0].fired).toBe(true);
    expect(fireCount).toBe(1);

    world.step(1);
    expect(fireCount).toBe(1);
  });

  test('injects fire in `.at` order regardless of declaration order', () => {
    const AtcSim = loadRuntime();
    const order = [];
    AtcSim.Injects.register('test.order', inject => order.push(inject.id));
    const world = worldWithInjects(AtcSim, [
      { id: 'second', at: 10, type: 'test.order', payload: {} },
      { id: 'first', at: 2, type: 'test.order', payload: {} }
    ]);

    for (let i = 0; i < 12; i += 1) world.step(1);
    expect(order).toEqual(['first', 'second']);
  });

  test('an unknown inject type does not throw and still gets marked fired', () => {
    const AtcSim = loadRuntime();
    const world = worldWithInjects(AtcSim, [{ id: 'x', at: 1, type: 'nonexistent', payload: {} }]);
    expect(() => { for (let i = 0; i < 3; i += 1) world.step(1); }).not.toThrow();
    expect(world.injects[0].fired).toBe(true);
  });

  test('the built-in windChange type is registered and updates world.wind', () => {
    const AtcSim = loadRuntime();
    const world = worldWithInjects(AtcSim, [
      { id: 'w', at: 1, type: 'windChange', payload: { directionDeg: 200, speedKt: 25 } }
    ]);
    expect(world.wind).toEqual({ directionDeg: 90, speedKt: 8 });

    for (let i = 0; i < 2; i += 1) world.step(1);
    expect(world.wind).toEqual({ directionDeg: 200, speedKt: 25 });

    const entries = world.eventLog.byKind(AtcSim.EventLog.KIND.SCENARIO);
    const windEntry = entries.find(entry => entry.detail && entry.detail.event === 'windChange');
    expect(windEntry).toBeDefined();
    expect(windEntry.detail.previousWind).toEqual({ directionDeg: 90, speedKt: 8 });
  });
});

// Section 8's later complication types (steps 4-6): each registered the same way windChange is,
// each tested the same way - fire against a world with one live aircraft, assert the resulting
// mutation and the log entry it leaves behind.

function worldWithAircraft(AtcSim, injects) {
  const scenario = {
    seed: 'injects-test-2',
    traffic: [{ callsign: 'CVA51', type: 'C208', flight: 'departure', spawnAt: 0, gate: 'G1' }],
    injects
  };
  const world = AtcSim.World.create({ scenario, seed: scenario.seed });
  world.step(0.1); // let the traffic entry actually spawn before the inject looks it up
  return world;
}

describe('ATC Sim priorityRequest inject', () => {
  test('tags the named aircraft as priority and logs it', () => {
    const AtcSim = loadRuntime();
    const world = worldWithAircraft(AtcSim, [
      { id: 'p', at: 1, type: 'priorityRequest', payload: { callsign: 'CVA51', reason: 'low fuel' } }
    ]);

    for (let i = 0; i < 10; i += 1) world.step(0.2);

    const aircraft = world.find('CVA51');
    expect(aircraft.tags).toContain('priority');

    const entry = world.eventLog.byKind(AtcSim.EventLog.KIND.SCENARIO)
      .find(item => item.detail && item.detail.event === 'priorityRequest');
    expect(entry).toBeDefined();
  });
});

describe('ATC Sim lostComms inject', () => {
  test('flips aircraft.nordo and logs it', () => {
    const AtcSim = loadRuntime();
    const world = worldWithAircraft(AtcSim, [
      { id: 'n', at: 1, type: 'lostComms', payload: { callsign: 'CVA51' } }
    ]);

    expect(world.find('CVA51').nordo).toBe(false);
    for (let i = 0; i < 10; i += 1) world.step(0.2);
    expect(world.find('CVA51').nordo).toBe(true);

    const entry = world.eventLog.byKind(AtcSim.EventLog.KIND.SCENARIO)
      .find(item => item.detail && item.detail.event === 'lostComms');
    expect(entry).toBeDefined();
  });

  test('a static "nordo" traffic tag also spawns the aircraft already NORDO', () => {
    const AtcSim = loadRuntime();
    const scenario = {
      seed: 'injects-test-nordo-static',
      traffic: [{ callsign: 'NVX1', type: 'C208', flight: 'departure', spawnAt: 0, gate: 'G1', tags: ['nordo'] }],
      injects: []
    };
    const world = AtcSim.World.create({ scenario, seed: scenario.seed });
    world.step(0.1);
    expect(world.find('NVX1').nordo).toBe(true);
  });
});

describe('ATC Sim frequencyCongestion inject', () => {
  test('sets a self-expiring world.commsCongestion window', () => {
    const AtcSim = loadRuntime();
    const world = worldWithAircraft(AtcSim, [
      { id: 'c', at: 1, type: 'frequencyCongestion', payload: { durationSeconds: 30, delayMultiplier: 3 } }
    ]);

    expect(world.commsCongestion).toBeUndefined();
    for (let i = 0; i < 10; i += 1) world.step(0.2);

    expect(world.commsCongestion).toBeDefined();
    expect(world.commsCongestion.multiplier).toBe(3);
    // Fired once simTime crossed 1s, so `until` (fireTime + 30) is comfortably still ahead of
    // the current simTime (~2s at this point), and well short of fireTime + 30 + 1 as a sanity
    // ceiling - the exact fire tick depends on the step size, so this checks the window is real
    // and roughly the right size rather than pinning an exact float.
    expect(world.commsCongestion.until).toBeGreaterThan(world.simTime);
    expect(world.commsCongestion.until).toBeGreaterThan(29);
    expect(world.commsCongestion.until).toBeLessThan(32);

    const entry = world.eventLog.byKind(AtcSim.EventLog.KIND.SCENARIO)
      .find(item => item.detail && item.detail.event === 'frequencyCongestion');
    expect(entry).toBeDefined();
  });
});

describe('ATC Sim emergencyDeclared inject', () => {
  test('flags the aircraft as an emergency and logs an ALERT-kind entry', () => {
    const AtcSim = loadRuntime();
    const world = worldWithAircraft(AtcSim, [
      { id: 'e', at: 1, type: 'emergencyDeclared', payload: { callsign: 'CVA51', reason: 'engine' } }
    ]);

    for (let i = 0; i < 10; i += 1) world.step(0.2);

    const aircraft = world.find('CVA51');
    expect(aircraft.emergency).toBe(true);
    expect(aircraft.tags).toContain('emergency');

    const entry = world.eventLog.byKind(AtcSim.EventLog.KIND.ALERT)
      .find(item => item.detail && item.detail.event === 'emergencyDeclared');
    expect(entry).toBeDefined();
    expect(entry.detail.severity).toBe('emergency');
  });
});
