const { loadRuntime } = require('../helpers/atcSimRuntime');

// Airborne separation detection (js/sim/separation.js) - near-miss ALERTs vs. hard incidents,
// hysteresis so an ongoing conflict doesn't spam repeated alerts, and eligibility limited to
// airborne pairs. Builds a bare world directly (no scenario/traffic needed) and places aircraft
// at controlled positions, rather than choreographing a real in-air conflict through instructions.

function bareWorld(AtcSim) {
  return AtcSim.World.create({ scenario: { seed: 'separation-test', traffic: [] }, seed: 'separation-test' });
}

function airborne(AtcSim, world, callsign, x, y, altitudeFt) {
  const aircraft = AtcSim.Aircraft.create({
    callsign, type: 'E175', flight: 'departure', x, y, altitudeFt, headingDeg: 90, speedKt: 250, state: 'cruise'
  });
  world.aircraft.push(aircraft);
  return aircraft;
}

function grounded(AtcSim, world, callsign, x, y) {
  const aircraft = AtcSim.Aircraft.create({
    callsign, type: 'E175', flight: 'departure', x, y, altitudeFt: 0, headingDeg: 90, speedKt: 0, state: 'parked'
  });
  world.aircraft.push(aircraft);
  return aircraft;
}

function alerts(world, severity) {
  return world.eventLog.byKind(world.log.KIND.ALERT).filter(e => e.detail.severity === severity);
}

describe('ATC Sim airborne separation detection', () => {
  test('inside the alert box but outside the incident box logs a near-miss only', () => {
    const AtcSim = loadRuntime();
    const world = bareWorld(AtcSim);
    airborne(AtcSim, world, 'AAA1', 0, 0, 5000);
    airborne(AtcSim, world, 'BBB1', 2000, 0, 4700); // lateral 2000 < 3000, vertical 300 < 500

    AtcSim.Separation.check(world);

    expect(alerts(world, 'nearMiss')).toHaveLength(1);
    expect(alerts(world, 'incident')).toHaveLength(0);
    expect(world.incidents).toHaveLength(0);
  });

  test('inside the incident box logs both a near-miss-severity incident alert and an incident record', () => {
    const AtcSim = loadRuntime();
    const world = bareWorld(AtcSim);
    airborne(AtcSim, world, 'AAA1', 0, 0, 5000);
    airborne(AtcSim, world, 'BBB1', 800, 0, 5100); // lateral 800 < 1200, vertical 100 < 200

    AtcSim.Separation.check(world);

    expect(alerts(world, 'incident')).toHaveLength(1);
    expect(world.incidents).toHaveLength(1);
    expect(world.incidents[0].pair.sort()).toEqual(['AAA1', 'BBB1']);
  });

  test('an ongoing conflict does not spam a new alert every check', () => {
    const AtcSim = loadRuntime();
    const world = bareWorld(AtcSim);
    airborne(AtcSim, world, 'AAA1', 0, 0, 5000);
    airborne(AtcSim, world, 'BBB1', 2000, 0, 4700);

    AtcSim.Separation.check(world);
    AtcSim.Separation.check(world);
    AtcSim.Separation.check(world);

    expect(alerts(world, 'nearMiss')).toHaveLength(1);
  });

  test('re-alerts after separating out past the margin and re-converging', () => {
    const AtcSim = loadRuntime();
    const world = bareWorld(AtcSim);
    const a = airborne(AtcSim, world, 'AAA1', 0, 0, 5000);
    const b = airborne(AtcSim, world, 'BBB1', 2000, 0, 4700);

    AtcSim.Separation.check(world);
    expect(alerts(world, 'nearMiss')).toHaveLength(1);

    // Separate well past 1.2x the alert lateral threshold (3000 * 1.2 = 3600).
    b.x = a.x + 5000;
    AtcSim.Separation.check(world);

    b.x = a.x + 2000;
    AtcSim.Separation.check(world);
    expect(alerts(world, 'nearMiss')).toHaveLength(2);
  });

  test('close laterally but well separated vertically does not alert, and vice versa', () => {
    const AtcSim = loadRuntime();
    const world = bareWorld(AtcSim);
    airborne(AtcSim, world, 'AAA1', 0, 0, 5000);
    airborne(AtcSim, world, 'BBB1', 500, 0, 3000); // lateral tight, vertical 2000ft apart
    airborne(AtcSim, world, 'CCC1', 20000, 0, 5050); // vertical tight, lateral far apart

    AtcSim.Separation.check(world);

    expect(alerts(world, 'nearMiss')).toHaveLength(0);
    expect(alerts(world, 'incident')).toHaveLength(0);
  });

  test('a ground aircraft near an airborne one is not eligible', () => {
    const AtcSim = loadRuntime();
    const world = bareWorld(AtcSim);
    airborne(AtcSim, world, 'AAA1', 0, 0, 100);
    grounded(AtcSim, world, 'BBB1', 500, 0);

    AtcSim.Separation.check(world);

    expect(alerts(world, 'nearMiss')).toHaveLength(0);
    expect(alerts(world, 'incident')).toHaveLength(0);
  });
});
