const { loadRuntime } = require('../helpers/atcSimRuntime');

// career/shiftPlan.js: "what shift is next" - the piece career/record.js deliberately does not
// own. Pure functions over a career record, so these are plain unit tests, the same style
// AtcSim.career.test.js already uses for record.js itself.

describe('ATC Sim ShiftPlan.currentScenarioId', () => {
  test('a fresh career (academy not yet complete) always plays the Academy lesson', () => {
    const AtcSim = loadRuntime();
    const record = AtcSim.Career.defaults();
    expect(AtcSim.ShiftPlan.currentScenarioId(record)).toBe('tower_intro');
  });

  test('after the academy, a fresh developmental career starts the roster at index 0', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), { academyComplete: true });
    expect(AtcSim.ShiftPlan.currentScenarioId(record)).toBe('rdg_tower_dev_1');
  });

  test('shiftIndexInTier selects further into the roster', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), { academyComplete: true, shiftIndexInTier: 2 });
    expect(AtcSim.ShiftPlan.currentScenarioId(record)).toBe('rdg_tower_dev_3');
  });

  test('an index past the end of the roster clamps to the last shift', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), { academyComplete: true, shiftIndexInTier: 99 });
    expect(AtcSim.ShiftPlan.currentScenarioId(record)).toBe('rdg_tower_dev_4');
  });

  test('retraining always resolves to the easiest shift in the current tier, ignoring the index', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(),
      { academyComplete: true, tier: 'cpc', shiftIndexInTier: 3, retraining: true });
    expect(AtcSim.ShiftPlan.currentScenarioId(record)).toBe('rdg_tower_cpc_1');
  });

  test('the cpc roster is used once promoted', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(),
      { academyComplete: true, tier: 'cpc', shiftIndexInTier: 1 });
    expect(AtcSim.ShiftPlan.currentScenarioId(record)).toBe('rdg_tower_cpc_2');
  });

  // record.js's promotion logic is generic and has no idea Ridgeport's roster caps at CPC - a
  // tier the current facility has no roster for falls back to the facility's own ceiling (CPC for
  // Ridgeport), not back down to Developmental with its trainer hints.
  test('a tier past the current facility\'s ceiling falls back to that facility\'s top roster', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(),
      { academyComplete: true, tier: 'supervisor', shiftIndexInTier: 0 });
    expect(AtcSim.ShiftPlan.currentScenarioId(record)).toBe('rdg_tower_cpc_1');
  });

  test('a tier below the current facility\'s floor falls back to that facility\'s lowest roster', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(),
      { academyComplete: true, airport: 'HBV', tier: 'developmental', shiftIndexInTier: 0 });
    expect(AtcSim.ShiftPlan.currentScenarioId(record)).toBe('hbv_tower_cpc_1');
  });
});

describe('ATC Sim ShiftPlan.applyAfterShift', () => {
  function baseRecord(overrides) {
    return Object.assign(AtcSim().Career.defaults(), overrides);
  }
  let AtcSimInstance;
  function AtcSim() {
    if (!AtcSimInstance) AtcSimInstance = loadRuntime();
    return AtcSimInstance;
  }

  beforeEach(() => { AtcSimInstance = null; });

  test('flying the academy scenario sets academyComplete regardless of outcome', () => {
    const record = baseRecord({ academyComplete: false });
    const scenario = { id: 'tower_intro', tier: 'academy' };
    const next = AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'marginal');
    expect(next.academyComplete).toBe(true);
  });

  test('a terminated record is left completely unchanged', () => {
    const record = baseRecord({ academyComplete: true, terminated: true, shiftIndexInTier: 2 });
    const scenario = { id: 'rdg_tower_dev_3', tier: 'developmental' };
    const next = AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'pass');
    expect(next).toEqual(record);
  });

  test('a pass not at the end of the roster advances the index by one', () => {
    const record = baseRecord({ academyComplete: true, shiftIndexInTier: 0 });
    const scenario = { id: 'rdg_tower_dev_1', tier: 'developmental' };
    const next = AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'pass');
    expect(next.shiftIndexInTier).toBe(1);
  });

  test('a marginal or fail (not yet retraining) repeats the current shift', () => {
    const record = baseRecord({ academyComplete: true, shiftIndexInTier: 1 });
    const scenario = { id: 'rdg_tower_dev_2', tier: 'developmental' };
    expect(AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'marginal').shiftIndexInTier).toBe(1);
    expect(AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'fail').shiftIndexInTier).toBe(1);
  });

  test('once retraining is set, the index stays put until it clears', () => {
    const record = baseRecord({ academyComplete: true, shiftIndexInTier: 3, retraining: true });
    const scenario = { id: 'rdg_tower_dev_1', tier: 'developmental' };
    const next = AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'fail');
    expect(next.shiftIndexInTier).toBe(3);
  });

  test('a tier change (promotion) resets the index and clears careerAtCap', () => {
    // `record` reflects the state *after* Career.recordShift already promoted it to cpc; the
    // scenario just played was still a developmental one, which is how applyAfterShift detects
    // the transition.
    const record = baseRecord({ academyComplete: true, tier: 'cpc', shiftIndexInTier: 3, careerAtCap: false });
    const scenario = { id: 'rdg_tower_dev_4', tier: 'developmental' };
    const next = AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'pass');
    expect(next.shiftIndexInTier).toBe(0);
    expect(next.careerAtCap).toBe(false);
  });

  test('a pass on the last CPC shift sets careerAtCap and holds the index (Ridgeport caps at CPC)', () => {
    const roster = AtcSim().ShiftPlan.ROSTERS.RDG.cpc;
    const lastIndex = roster.length - 1;
    const record = baseRecord({ academyComplete: true, tier: 'cpc', shiftIndexInTier: lastIndex });
    const scenario = { id: roster[lastIndex], tier: 'cpc' };
    const next = AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'pass');
    expect(next.careerAtCap).toBe(true);
    expect(next.shiftIndexInTier).toBe(lastIndex);
  });

  // record.js's applyProgression promotes on every 3 consecutive passes regardless of whether
  // the new tier has content at the current facility - simulate that happening past Ridgeport's
  // CPC ceiling and confirm shiftPlan.js clamps the tier back down instead of quietly regressing
  // to the Developmental roster.
  test('a record.js promotion past the facility ceiling is clamped back down', () => {
    const roster = AtcSim().ShiftPlan.ROSTERS.RDG.cpc;
    const lastIndex = roster.length - 1;
    // Mirrors what career/record.js's applyProgression actually produces: .tier already advanced
    // past 'cpc', consecutivePasses reset to 0 by that same promotion.
    const record = baseRecord({
      academyComplete: true, tier: 'supervisor', shiftIndexInTier: lastIndex,
      careerAtCap: true, consecutivePasses: 0
    });
    const scenario = { id: roster[lastIndex], tier: 'cpc' };
    const next = AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'pass');

    expect(next.tier).toBe('cpc');
    expect(next.careerAtCap).toBe(true);
    expect(next.shiftIndexInTier).toBe(lastIndex);
    expect(AtcSim().ShiftPlan.currentScenarioId(next)).toBe(roster[lastIndex]);
  });

  test('a pass on developmental\'s last shift holds the index (promotion is record.js\'s job)', () => {
    const roster = AtcSim().ShiftPlan.ROSTERS.RDG.developmental;
    const lastIndex = roster.length - 1;
    const record = baseRecord({ academyComplete: true, tier: 'developmental', shiftIndexInTier: lastIndex });
    const scenario = { id: roster[lastIndex], tier: 'developmental' };
    const next = AtcSim().ShiftPlan.applyAfterShift(record, scenario, 'pass');
    expect(next.shiftIndexInTier).toBe(lastIndex);
    expect(next.careerAtCap).toBe(false);
  });
});

describe('ATC Sim ShiftPlan job board', () => {
  let AtcSimInstance;
  function AtcSim() {
    if (!AtcSimInstance) AtcSimInstance = loadRuntime();
    return AtcSimInstance;
  }
  beforeEach(() => { AtcSimInstance = null; });

  test('a facility with no applyRequirement is always eligible', () => {
    const record = AtcSim().Career.defaults();
    const board = AtcSim().ShiftPlan.jobBoard(record);
    const cdr = board.find(item => item.airport === 'CDR');
    expect(cdr.eligible).toBe(true);
  });

  test('the current facility is never a valid application target', () => {
    const record = AtcSim().Career.defaults();
    const board = AtcSim().ShiftPlan.jobBoard(record);
    const rdg = board.find(item => item.airport === 'RDG');
    expect(rdg.current).toBe(true);
    expect(rdg.eligible).toBe(false);
  });

  test('Harborview is locked until CPC tier and enough passes since hire', () => {
    const record = Object.assign(AtcSim().Career.defaults(), { tier: 'developmental' });
    let board = AtcSim().ShiftPlan.jobBoard(record);
    expect(board.find(item => item.airport === 'HBV').eligible).toBe(false);

    const cpcRecord = Object.assign(AtcSim().Career.defaults(), { tier: 'cpc', passes: 3 });
    board = AtcSim().ShiftPlan.jobBoard(cpcRecord);
    expect(board.find(item => item.airport === 'HBV').eligible).toBe(true);
  });

  test('applyForJob rejects an ineligible posting and leaves the record unchanged', () => {
    const record = AtcSim().Career.defaults();
    const { record: next, error } = AtcSim().ShiftPlan.applyForJob(record, 'HBV');
    expect(error).toBeTruthy();
    expect(next).toBe(record);
  });

  test('applyForJob on an eligible posting switches airport, resets the roster index, and records the hire', () => {
    const record = Object.assign(AtcSim().Career.defaults(),
      { academyComplete: true, tier: 'cpc', passes: 3, shiftIndexInTier: 3 });
    const { record: next, error } = AtcSim().ShiftPlan.applyForJob(record, 'HBV');
    expect(error).toBeNull();
    expect(next.airport).toBe('HBV');
    expect(next.shiftIndexInTier).toBe(0);
    expect(next.careerAtCap).toBe(false);
    expect(next.airportsWorked[next.airportsWorked.length - 1].airport).toBe('HBV');
    expect(AtcSim().ShiftPlan.currentScenarioId(next)).toBe('hbv_tower_cpc_1');
  });
});
