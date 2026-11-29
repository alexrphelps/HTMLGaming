const { loadRuntime } = require('../helpers/atcSimRuntime');

// The discipline framework (design doc S3/S5): record.discipline, the migration that keeps every
// save written before it existed meaning what it meant, and career/shiftPlan.js's discipline axis
// over the rosters and the job board.
//
// The load-bearing assertion in this file is the *tower* one in each pair. A discipline axis that
// changes what a tower career sees is a regression, not a feature - so most tests here pin the
// tower path as unchanged and only then check the tracon path does something new.

beforeEach(() => {
  try {
    global.localStorage.removeItem('atc_sim:save:v1');
  } catch (error) {
    // Nothing to clear.
  }
});

describe('ATC Sim career record - discipline field', () => {
  test('a fresh career has no discipline yet - the Academy is shared', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.Career.defaults().discipline).toBeNull();
  });

  test('a save that never finished the Academy keeps a null discipline', () => {
    const AtcSim = loadRuntime();
    AtcSim.Career.save(global, AtcSim.Career.defaults());
    expect(AtcSim.Career.load(global).discipline).toBeNull();
  });

  test('a legacy save with the Academy behind it migrates to tower, not to the chooser', () => {
    const AtcSim = loadRuntime();
    // A save written before disciplines existed: no `discipline` key at all.
    const legacy = AtcSim.Career.defaults();
    delete legacy.discipline;
    legacy.academyComplete = true;
    legacy.tier = 'cpc';
    legacy.shiftIndexInTier = 2;
    global.localStorage.setItem('atc_sim:save:v1', JSON.stringify(legacy));

    const loaded = AtcSim.Career.load(global);
    expect(loaded.discipline).toBe('tower');
    // And the rest of the career still means exactly what it meant.
    expect(loaded.tier).toBe('cpc');
    expect(loaded.shiftIndexInTier).toBe(2);
  });

  test('a legacy save mid-career but pre-Academy-flag still migrates to tower', () => {
    const AtcSim = loadRuntime();
    const legacy = AtcSim.Career.defaults();
    delete legacy.discipline;
    legacy.shiftsFlown = 5;
    global.localStorage.setItem('atc_sim:save:v1', JSON.stringify(legacy));

    expect(AtcSim.Career.load(global).discipline).toBe('tower');
  });

  test('an unrecognised discipline string falls through to the same migration rule', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), {
      discipline: 'oceanic', academyComplete: true
    });
    global.localStorage.setItem('atc_sim:save:v1', JSON.stringify(record));

    expect(AtcSim.Career.load(global).discipline).toBe('tower');
  });

  test('a real discipline round-trips through storage untouched', () => {
    const AtcSim = loadRuntime();
    AtcSim.Career.save(global, Object.assign(AtcSim.Career.defaults(), {
      discipline: 'tracon', academyComplete: true
    }));
    expect(AtcSim.Career.load(global).discipline).toBe('tracon');
  });
});

describe('ATC Sim ShiftPlan - discipline selection', () => {
  test('needsDisciplineChoice is true only between the Academy and a choice', () => {
    const AtcSim = loadRuntime();
    const fresh = AtcSim.Career.defaults();
    expect(AtcSim.ShiftPlan.needsDisciplineChoice(fresh)).toBe(false);

    const graduated = Object.assign({}, fresh, { academyComplete: true });
    expect(AtcSim.ShiftPlan.needsDisciplineChoice(graduated)).toBe(true);

    const chosen = Object.assign({}, graduated, { discipline: 'tower' });
    expect(AtcSim.ShiftPlan.needsDisciplineChoice(chosen)).toBe(false);
  });

  test('a terminated career is never asked to choose', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), {
      academyComplete: true, terminated: true
    });
    expect(AtcSim.ShiftPlan.needsDisciplineChoice(record)).toBe(false);
  });

  test('disciplinesAt reports what each facility is actually staffed for', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.ShiftPlan.disciplinesAt('RDG')).toEqual(['tower', 'tracon', 'enroute']);
    expect(AtcSim.ShiftPlan.disciplinesAt('CDR')).toEqual(['tower']);
    expect(AtcSim.ShiftPlan.disciplinesAt('MMT')).toEqual(['tower']);
  });

  test('chooseDiscipline restarts the roster - certification carries, procedures do not', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), {
      academyComplete: true, tier: 'cpc', shiftIndexInTier: 3, careerAtCap: true, retraining: true
    });

    const { record: next, error } = AtcSim.ShiftPlan.chooseDiscipline(record, 'tracon');
    expect(error).toBeNull();
    expect(next.discipline).toBe('tracon');
    expect(next.tier).toBe('cpc');
    expect(next.shiftIndexInTier).toBe(0);
    expect(next.careerAtCap).toBe(false);
    expect(next.retraining).toBe(false);
  });

  test('chooseDiscipline rejects a position the facility does not staff', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), {
      academyComplete: true, airport: 'CDR'
    });

    const { record: next, error } = AtcSim.ShiftPlan.chooseDiscipline(record, 'tracon');
    expect(error).toMatch(/no tracon position/i);
    expect(next).toBe(record);
  });

  test('chooseDiscipline rejects an unknown position', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), { academyComplete: true });
    expect(AtcSim.ShiftPlan.chooseDiscipline(record, 'oceanic').error).toMatch(/unknown position/i);
  });

  test('chooseDiscipline clamps a tier the new position has no roster for', () => {
    const AtcSim = loadRuntime();
    // Ridgeport Approach tops out at CPC, so a Supervisor picking it lands on CPC.
    const record = Object.assign(AtcSim.Career.defaults(), {
      academyComplete: true, tier: 'supervisor'
    });
    expect(AtcSim.ShiftPlan.chooseDiscipline(record, 'tracon').record.tier).toBe('cpc');
  });
});

describe('ATC Sim ShiftPlan - discipline routing', () => {
  test('currentScenarioId routes by discipline', () => {
    const AtcSim = loadRuntime();
    const base = Object.assign(AtcSim.Career.defaults(), { academyComplete: true });

    expect(AtcSim.ShiftPlan.currentScenarioId(Object.assign({}, base, { discipline: 'tower' })))
      .toBe('rdg_tower_dev_1');
    expect(AtcSim.ShiftPlan.currentScenarioId(Object.assign({}, base, { discipline: 'tracon' })))
      .toBe('rdg_tracon_dev_1');
  });

  test('a record with no discipline still resolves to a real scenario', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), { academyComplete: true });
    const id = AtcSim.ShiftPlan.currentScenarioId(record);
    expect(typeof id).toBe('string');
    expect(AtcSim.Scenarios.get(id)).not.toBeNull();
  });

  test('rosterFor defaults to tower when no discipline is passed', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.ShiftPlan.rosterFor('RDG', 'cpc')).toEqual(AtcSim.ShiftPlan.ROSTERS.RDG.cpc);
  });

  test('every scenario a discipline roster names is registered, and is that discipline', () => {
    const AtcSim = loadRuntime();
    const rosters = AtcSim.ShiftPlan.DISCIPLINE_ROSTERS;

    Object.keys(rosters).forEach(discipline => {
      Object.keys(rosters[discipline]).forEach(airportId => {
        Object.keys(rosters[discipline][airportId]).forEach(tier => {
          rosters[discipline][airportId][tier].forEach(scenarioId => {
            const scenario = AtcSim.Scenarios.get(scenarioId);
            expect(scenario).not.toBeNull();
            expect(scenario.discipline).toBe(discipline);
            expect(scenario.tier).toBe(tier);
          });
        });
      });
    });
  });
});

describe('ATC Sim ShiftPlan - job board discipline filter', () => {
  test('a tower career sees exactly the board it always saw', () => {
    const AtcSim = loadRuntime();
    const withDiscipline = Object.assign(AtcSim.Career.defaults(), { discipline: 'tower' });
    const without = AtcSim.Career.defaults();

    expect(AtcSim.ShiftPlan.jobBoard(withDiscipline)).toEqual(AtcSim.ShiftPlan.jobBoard(without));
  });

  test('an approach career cannot apply to a facility with no approach position', () => {
    const AtcSim = loadRuntime();
    const record = Object.assign(AtcSim.Career.defaults(), {
      discipline: 'tracon', academyComplete: true, tier: 'cpc', passes: 20
    });

    const board = AtcSim.ShiftPlan.jobBoard(record);
    const cedarFork = board.find(item => item.airport === 'CDR');
    expect(cedarFork.eligible).toBe(false);
    expect(cedarFork.reason).toMatch(/no tracon position/i);
  });

  test('an unmet requirement is still reported ahead of the position filter', () => {
    const AtcSim = loadRuntime();
    // Developmental, so Harborview's minTier gate bites first - that is the actionable half.
    const record = Object.assign(AtcSim.Career.defaults(), { discipline: 'tracon' });
    const harborview = AtcSim.ShiftPlan.jobBoard(record).find(item => item.airport === 'HBV');
    expect(harborview.eligible).toBe(false);
    expect(harborview.reason).toMatch(/certification/i);
  });
});
