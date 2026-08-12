const { loadRuntime, run, runUntil, issueAndSettle } = require('../helpers/atcSimRuntime');

// The crosswind ground-handling penalty (js/sim/aircraft.js's crosswindPenaltyFactor, applied in
// stepTakeoffRoll/stepRollout) - a departure's takeoff roll and an arrival's landing rollout
// should measurably take longer once the crosswind component exceeds the configured threshold.
//
// Builds sessions with `injects: []` rather than using tower_intro's own scheduled crosswind
// inject, so this file's timing is independent of exactly when/what that inject does.

function sessionWithoutInjects(AtcSim) {
  const base = AtcSim.Scenarios.get('tower_intro');
  const scenario = Object.assign({}, base, { injects: [] });
  const world = AtcSim.World.create({ scenario, seed: scenario.seed });
  const pipeline = AtcSim.Pipeline.create(world, {});
  return { AtcSim, world, pipeline, scenario };
}

describe('ATC Sim crosswind ground-handling penalty', () => {
  test('Geo.crosswindComponent matches hand-checked angle/speed pairs', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.Geo.crosswindComponent(90, 10, 90)).toBeCloseTo(0, 5); // straight headwind
    expect(AtcSim.Geo.crosswindComponent(180, 10, 90)).toBeCloseTo(10, 5); // pure crosswind
    expect(AtcSim.Geo.crosswindComponent(270, 10, 90)).toBeCloseTo(0, 5); // straight tailwind
    expect(AtcSim.Geo.crosswindComponent(150, 18, 90)).toBeCloseTo(15.588, 2); // the scenario's own inject
  });

  test('a takeoff roll takes measurably longer under a crosswind than baseline wind', () => {
    const AtcSim = loadRuntime();

    function rollDuration(wind) {
      const session = sessionWithoutInjects(AtcSim);
      run(session, 1);
      issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });
      runUntil(session, 240, () => session.world.find('RDG412').state === 'holdingShort');
      if (wind) session.world.wind = wind;

      issueAndSettle(session, 'RDG412', 'clearedForTakeoff', {});
      const start = session.world.simTime;
      const airborne = runUntil(session, 120, () => session.world.find('RDG412').state === 'climbout');
      expect(airborne).toBe(true);
      return session.world.simTime - start;
    }

    const baseline = rollDuration(null);
    const crosswind = rollDuration({ directionDeg: 150, speedKt: 18 });

    // Comparing the difference (not a ratio) isolates the roll-specific penalty from the shared,
    // wind-independent "taxi onto the runway" time both measurements include.
    expect(crosswind - baseline).toBeGreaterThan(3);
  });

  test('a landing rollout takes measurably longer under a crosswind than baseline wind', () => {
    const AtcSim = loadRuntime();

    function rolloutDuration(wind) {
      const session = sessionWithoutInjects(AtcSim);
      run(session, 3); // CVA51 spawns at t=2
      if (wind) session.world.wind = wind;
      issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });

      const reachedRollout = runUntil(session, 300, () => session.world.find('CVA51').state === 'rollout');
      expect(reachedRollout).toBe(true);

      const start = session.world.simTime;
      const reachedTaxiIn = runUntil(session, 120, () => session.world.find('CVA51').state === 'taxiIn');
      expect(reachedTaxiIn).toBe(true);
      return session.world.simTime - start;
    }

    const baseline = rolloutDuration(null);
    const crosswind = rolloutDuration({ directionDeg: 150, speedKt: 18 });

    expect(crosswind - baseline).toBeGreaterThan(2);
  });
});
