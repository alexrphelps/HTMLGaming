const { loadRuntime } = require('../helpers/atcSimRuntime');

// The persistent career record (js/career/record.js): load/save round-tripping through
// localStorage, and the tier-progression math built on top of it (promotion/retraining/
// termination/reset). Pure logic - these tests build fake `report` objects directly rather than
// flying a real shift, the same style AtcSim.evaluation.test.js already uses.

// jsdom's localStorage is shared for the whole test file, not reset per test - clearing the key
// before every test keeps each one's initial load() reading independent of run order, mirroring
// AtcSim.tutorial.test.js's existing beforeEach for exactly the same reason.
beforeEach(() => {
  try {
    global.localStorage.removeItem('atc_sim:save:v1');
  } catch (error) {
    // Nothing to clear.
  }
});

function report(outcome, overrides) {
  return Object.assign({
    outcome,
    scores: { safety: 100, efficiency: 100, professionalism: 100, overall: 100 },
    metrics: {}
  }, overrides);
}

describe('ATC Sim career record - load/save', () => {
  test('load() on empty storage returns defaults()', () => {
    const AtcSim = loadRuntime();
    const record = AtcSim.Career.load(global);
    expect(record).toEqual(AtcSim.Career.defaults());
  });

  test('save() then a fresh load() round-trips the record', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), { shiftsFlown: 3, tier: 'cpc' });
    AtcSim.Career.save(global, record);

    const reloaded = AtcSim.Career.load(global);
    expect(reloaded.shiftsFlown).toBe(3);
    expect(reloaded.tier).toBe('cpc');
  });

  test('a version-mismatched record has its valid fields carried forward, not discarded wholesale', () => {
    const AtcSim = loadRuntime();
    global.localStorage.setItem('atc_sim:save:v1', JSON.stringify({
      saveVersion: 999, tier: 'manager', shiftsFlown: 12, history: [{ outcome: 'pass' }]
    }));

    const record = AtcSim.Career.load(global);
    // The valid fields the old save actually had survive the version mismatch...
    expect(record.tier).toBe('manager');
    expect(record.shiftsFlown).toBe(12);
    expect(record.history).toEqual([{ outcome: 'pass' }]);
    // ...while the current saveVersion is stamped on the reconciled record, and any field the
    // old save never had falls back to its default rather than being undefined.
    expect(record.saveVersion).toBe(AtcSim.Career.defaults().saveVersion);
    expect(record.passes).toBe(0);
  });

  test('career/shiftPlan.js\'s own fields (academyComplete, shiftIndexInTier, careerAtCap) round-trip', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(),
      { academyComplete: true, shiftIndexInTier: 2, careerAtCap: true });
    AtcSim.Career.save(global, record);

    const reloaded = AtcSim.Career.load(global);
    expect(reloaded.academyComplete).toBe(true);
    expect(reloaded.shiftIndexInTier).toBe(2);
    expect(reloaded.careerAtCap).toBe(true);
  });

  test('an old save without academyComplete/shiftIndexInTier/careerAtCap falls back to defaults for them', () => {
    const AtcSim = loadRuntime();
    global.localStorage.setItem('atc_sim:save:v1', JSON.stringify({
      saveVersion: AtcSim.Career.defaults().saveVersion, tier: 'cpc', shiftsFlown: 5
    }));

    const record = AtcSim.Career.load(global);
    expect(record.academyComplete).toBe(false);
    expect(record.shiftIndexInTier).toBe(0);
    expect(record.careerAtCap).toBe(false);
  });

  test('a field with a corrupt type (e.g. a non-array history) falls back to its default instead of crashing', () => {
    const AtcSim = loadRuntime();
    global.localStorage.setItem('atc_sim:save:v1', JSON.stringify({
      saveVersion: AtcSim.Career.defaults().saveVersion, tier: 'cpc', shiftsFlown: 'not-a-number', history: 'not-an-array'
    }));

    const record = AtcSim.Career.load(global);
    expect(record.tier).toBe('cpc');
    expect(record.shiftsFlown).toBe(0);
    expect(record.history).toEqual([]);
  });

  test('corrupt JSON in storage is discarded and defaults() returned instead', () => {
    const AtcSim = loadRuntime();
    global.localStorage.setItem('atc_sim:save:v1', 'not json');

    const record = AtcSim.Career.load(global);
    expect(record).toEqual(AtcSim.Career.defaults());
  });
});

describe('ATC Sim career record - recordShift', () => {
  test('does not mutate its input record', () => {
    const AtcSim = loadRuntime();
    const before = AtcSim.Career.defaults();
    const snapshot = JSON.parse(JSON.stringify(before));

    AtcSim.Career.recordShift(before, report('pass'), { id: 'tower_intro' }, { simTime: 120 });
    expect(before).toEqual(snapshot);
  });

  test('a pass increments passes and the consecutive-pass streak, and clears retraining', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), { retraining: true });
    const { record: next } = AtcSim.Career.recordShift(record, report('pass'), { id: 'tower_intro' }, { simTime: 1 });

    expect(next.passes).toBe(1);
    expect(next.consecutivePasses).toBe(1);
    expect(next.consecutiveFails).toBe(0);
    expect(next.retraining).toBe(false);
  });

  test('a fail increments fails and the consecutive-fail streak, resetting the pass streak', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), { consecutivePasses: 2 });
    const { record: next } = AtcSim.Career.recordShift(record, report('fail'), { id: 'tower_intro' }, { simTime: 1 });

    expect(next.fails).toBe(1);
    expect(next.consecutiveFails).toBe(1);
    expect(next.consecutivePasses).toBe(0);
  });

  test('a marginal resets both streaks without counting as either', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), { consecutivePasses: 2, consecutiveFails: 1 });
    const { record: next } = AtcSim.Career.recordShift(record, report('marginal'), { id: 'tower_intro' }, { simTime: 1 });

    expect(next.marginals).toBe(1);
    expect(next.consecutivePasses).toBe(0);
    expect(next.consecutiveFails).toBe(0);
  });

  test('history is capped, dropping the oldest entries first', () => {
    const AtcSim = loadRuntime();
    let record = AtcSim.Career.defaults();
    for (let i = 0; i < 25; i += 1) {
      const outcome = AtcSim.Career.recordShift(record, report('pass'), { id: 'shift-' + i }, { simTime: i });
      record = outcome.record;
    }

    expect(record.history.length).toBeLessThanOrEqual(20);
    expect(record.history[record.history.length - 1].scenarioId).toBe('shift-24');
    expect(record.history.some(entry => entry.scenarioId === 'shift-0')).toBe(false);
  });
});

describe('ATC Sim career record - tier progression', () => {
  test('three consecutive passes promotes one tier and resets the streak', () => {
    const AtcSim = loadRuntime();
    let record = AtcSim.Career.defaults();
    let narrative = null;
    for (let i = 0; i < 3; i += 1) {
      const outcome = AtcSim.Career.recordShift(record, report('pass'), { id: 'tower_intro' }, { simTime: i });
      record = outcome.record;
      narrative = outcome.narrative;
    }

    expect(record.tier).toBe('cpc'); // developmental -> cpc
    expect(record.consecutivePasses).toBe(0);
    expect(narrative).toEqual({ kind: 'promoted', tier: 'cpc' });
  });

  test('two consecutive fails sets retraining without changing tier', () => {
    const AtcSim = loadRuntime();
    let record = AtcSim.Career.defaults();
    let narrative = null;
    for (let i = 0; i < 2; i += 1) {
      const outcome = AtcSim.Career.recordShift(record, report('fail'), { id: 'tower_intro' }, { simTime: i });
      record = outcome.record;
      narrative = outcome.narrative;
    }

    expect(record.retraining).toBe(true);
    expect(record.tier).toBe('developmental');
    expect(narrative).toEqual({ kind: 'retraining', tier: 'developmental' });
  });

  test('four consecutive fails terminates the career', () => {
    const AtcSim = loadRuntime();
    let record = AtcSim.Career.defaults();
    let narrative = null;
    for (let i = 0; i < 4; i += 1) {
      const outcome = AtcSim.Career.recordShift(record, report('fail'), { id: 'tower_intro' }, { simTime: i });
      record = outcome.record;
      narrative = outcome.narrative;
    }

    expect(record.terminated).toBe(true);
    expect(narrative).toEqual({ kind: 'terminated', tier: 'developmental' });
  });

  test('a terminated record ignores further shifts until reset', () => {
    const AtcSim = loadRuntime();
    let record = AtcSim.Career.defaults();
    for (let i = 0; i < 4; i += 1) {
      record = AtcSim.Career.recordShift(record, report('fail'), { id: 'tower_intro' }, { simTime: i }).record;
    }
    const frozenFails = record.fails;

    const outcome = AtcSim.Career.recordShift(record, report('pass'), { id: 'tower_intro' }, { simTime: 99 });
    expect(outcome.record.terminated).toBe(true);
    expect(outcome.record.fails).toBe(frozenFails);
    expect(outcome.narrative).toBeNull();
  });

  test('resetCareer zeroes everything and increments careersStarted', () => {
    const AtcSim = loadRuntime();
    let record = AtcSim.Career.defaults();
    for (let i = 0; i < 4; i += 1) {
      record = AtcSim.Career.recordShift(record, report('fail'), { id: 'tower_intro' }, { simTime: i }).record;
    }

    const fresh = AtcSim.Career.resetCareer(record);
    expect(fresh.terminated).toBe(false);
    expect(fresh.tier).toBe('developmental');
    expect(fresh.fails).toBe(0);
    expect(fresh.history).toHaveLength(0);
    expect(fresh.careersStarted).toBe(2);
  });
});
