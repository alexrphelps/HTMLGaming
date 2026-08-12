const { loadRuntime } = require('../helpers/atcSimRuntime');

// Sandbox Mode's scenario builder (js/scenarios/sandbox.js) - pure data, no registration side
// effect. "No career consequences" comes entirely from evaluation: null, the same gate
// checkShiftComplete() already uses to skip both the debrief screen and Career.recordShift.

describe('ATC Sim sandbox scenario builder', () => {
  test('produces the right traffic count per density', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.Sandbox.build({ density: 'light' }).traffic).toHaveLength(2);
    expect(AtcSim.Sandbox.build({ density: 'normal' }).traffic).toHaveLength(3);
    expect(AtcSim.Sandbox.build({ density: 'busy' }).traffic).toHaveLength(4);
  });

  test('falls back to normal density for an unknown value', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.Sandbox.build({ density: 'chaotic' }).traffic).toHaveLength(3);
    expect(AtcSim.Sandbox.build({}).traffic).toHaveLength(3);
  });

  test('carries the requested wind', () => {
    const AtcSim = loadRuntime();
    const scenario = AtcSim.Sandbox.build({ wind: { directionDeg: 150, speedKt: 18 } });
    expect(scenario.wind).toEqual({ directionDeg: 150, speedKt: 18 });
  });

  test('has no evaluation - the "no career consequences" contract', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.Sandbox.build({}).evaluation).toBeNull();
  });

  test('has no injects - the player sets wind directly instead', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.Sandbox.build({}).injects).toEqual([]);
  });

  test('registers and builds a world cleanly for every density, with no normalize() problems', () => {
    const AtcSim = loadRuntime();
    AtcSim.Sandbox.DENSITIES.forEach(density => {
      const result = AtcSim.ScenarioSchema.normalize(AtcSim.Sandbox.build({ density }));
      expect(result.problems).toEqual([]);

      const scenario = AtcSim.Scenarios.register(AtcSim.Sandbox.build({ density }));
      const world = AtcSim.World.create({ scenario, seed: scenario.seed });
      expect(world.airport.id).toBe('RDG');
      expect(() => world.step(world.config.simStepSeconds)).not.toThrow();
    });
  });

  test('a given density is deterministic - same seed, same starting traffic', () => {
    const AtcSim = loadRuntime();
    const a = AtcSim.Sandbox.build({ density: 'busy' });
    const b = AtcSim.Sandbox.build({ density: 'busy' });
    expect(a.seed).toBe(b.seed);
    expect(a.traffic).toEqual(b.traffic);
  });
});
