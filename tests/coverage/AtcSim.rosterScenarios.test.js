const { loadRuntime } = require('../helpers/atcSimRuntime');

// Smoke coverage for every facility's career roster (career/shiftPlan.js's ROSTERS): every
// scenario id it references actually registered, and re-normalizing it reports no problems (a
// typo'd gate, unknown aircraft type, or duplicate callsign would otherwise load "successfully"
// but silently wrong - see scenarios/schema.js's normalize()).

describe('ATC Sim career roster scenarios', () => {
  const AtcSim = loadRuntime();
  const ROSTERS = AtcSim.ShiftPlan.ROSTERS;

  const allIds = [];
  Object.keys(ROSTERS).forEach(airportId => {
    Object.keys(ROSTERS[airportId]).forEach(tier => {
      ROSTERS[airportId][tier].forEach(id => allIds.push({ airportId, tier, id }));
    });
  });

  test.each(allIds.map(entry => entry.id))('%s is registered and normalizes cleanly', id => {
    const scenario = AtcSim.Scenarios.get(id);
    expect(scenario).not.toBeNull();

    const { problems } = AtcSim.ScenarioSchema.normalize(scenario);
    expect(problems).toEqual([]);
  });

  test('every roster scenario is tagged with its facility\'s airport id and roster tier', () => {
    allIds.forEach(entry => {
      const scenario = AtcSim.Scenarios.get(entry.id);
      expect(scenario.airport).toBe(entry.airportId);
      expect(scenario.tier).toBe(entry.tier);
    });
  });

  test('every roster scenario opts into evaluation, so a shift always reaches the debrief', () => {
    allIds.forEach(entry => {
      const scenario = AtcSim.Scenarios.get(entry.id);
      expect(scenario.evaluation).not.toBeNull();
      expect(scenario.evaluation.enabled).toBe(true);
    });
  });

  test('every registered airport has a meta block with a valid maxTier', () => {
    Object.keys(AtcSim.Airports.AIRPORTS).forEach(airportId => {
      const meta = AtcSim.Airports.get(airportId).meta;
      expect(meta).toBeTruthy();
      expect(AtcSim.ScenarioSchema.TIERS).toContain(meta.maxTier);
    });
  });
});
