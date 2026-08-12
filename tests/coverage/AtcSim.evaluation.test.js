const { loadRuntime } = require('../helpers/atcSimRuntime');

// The end-of-shift debrief (js/scoring/evaluation.js) is pure arithmetic over the event log, so
// these tests feed it canned log entries rather than flying a whole shift - the flight-mechanics
// end of things is already covered by AtcSim.sim.test.js and AtcSim.shiftComplete.test.js.

function scenarioWith(trafficCount, evaluationOverrides) {
  return {
    traffic: new Array(trafficCount).fill(0).map((_, i) => ({ callsign: 'AC' + i })),
    evaluation: Object.assign({
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      parSeconds: null,
      penalties: {
        missedReadback: 20, goAround: 10, rejection: 5, falseAlarmChallenge: 10, lossOfSeparation: 40
      },
      rewards: { caughtReadback: 5 }
    }, evaluationOverrides)
  };
}

describe('ATC Sim shift evaluation', () => {
  test('a clean shift scores perfectly and passes', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'landed', { event: 'gate' });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'handed off', { event: 'handoff' });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'handed off', { event: 'handoff' });

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(3), null);

    expect(report.scores.safety).toBe(100);
    expect(report.scores.professionalism).toBe(100);
    expect(report.scores.efficiency).toBe(100);
    expect(report.outcome).toBe('pass');
    expect(report.metrics.arrivalsLanded).toBe(1);
    expect(report.metrics.handoffsCompleted).toBe(2);
  });

  test('a missed read-back drags safety down', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    log.push(AtcSim.EventLog.KIND.MISSED, 'missed', {});
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'landed', { event: 'gate' });

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(1), null);

    expect(report.metrics.readbacksMissed).toBe(1);
    expect(report.scores.safety).toBe(80);
  });

  test('catching a wrong read-back rewards professionalism, clamped at 100', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    log.push(AtcSim.EventLog.KIND.CAUGHT, 'caught', {});

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(0), null);

    expect(report.metrics.readbacksCaught).toBe(1);
    expect(report.scores.professionalism).toBe(100);
  });

  test('a false-alarm challenge penalizes professionalism', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    log.push(AtcSim.EventLog.KIND.NOTE, 'false alarm', { caughtError: false });

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(0), null);

    expect(report.metrics.falseAlarms).toBe(1);
    expect(report.scores.professionalism).toBe(90);
  });

  test('a shift with no traffic scores full efficiency by convention', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(0), null);
    expect(report.scores.efficiency).toBe(100);
  });

  test('a bad enough shift fails', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    for (let i = 0; i < 5; i += 1) log.push(AtcSim.EventLog.KIND.MISSED, 'missed', {});

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(1), null);
    expect(report.scores.safety).toBe(0);
    expect(report.outcome).toBe('fail');
  });
});

describe('ATC Sim loss-of-separation scoring and outcome override', () => {
  test('zero incidents/near-misses is a no-op regression guard', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'landed', { event: 'gate' });

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(1), null);

    expect(report.metrics.nearMisses).toBe(0);
    expect(report.metrics.lossesOfSeparation).toBe(0);
    expect(report.scores.safety).toBe(100);
    expect(report.outcome).toBe('pass');
  });

  test('a near-miss alone does not penalize safety or change the outcome', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    log.push(AtcSim.EventLog.KIND.ALERT, 'near miss', { severity: 'nearMiss' });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'landed', { event: 'gate' });

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(1), null);

    expect(report.metrics.nearMisses).toBe(1);
    expect(report.scores.safety).toBe(100);
    expect(report.outcome).toBe('pass');
  });

  test('one loss of separation forces a fail outcome even though the weighted score alone would not', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    log.push(AtcSim.EventLog.KIND.ALERT, 'loss of separation', { severity: 'incident' });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'landed', { event: 'gate' });

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(1), null);

    expect(report.metrics.lossesOfSeparation).toBe(1);
    expect(report.scores.safety).toBe(60); // 100 - 40 penalty
    // efficiency and professionalism are both 100 here, so the weighted average alone
    // (60*0.4 + 100*0.3 + 100*0.3 = 84) would otherwise land at 'pass' - the override is load-bearing.
    expect(report.scores.overall).toBeGreaterThanOrEqual(80);
    expect(report.outcome).toBe('fail');
  });
});

describe('ATC Sim scenario schema evaluation normalization', () => {
  test('fills in defaults and renormalizes weights that do not sum to 1', () => {
    const AtcSim = loadRuntime();
    const { scenario, problems } = AtcSim.ScenarioSchema.normalize({
      id: 'test-eval',
      evaluation: { weights: { safety: 1, efficiency: 1, professionalism: 1 } }
    });

    const sum = scenario.evaluation.weights.safety + scenario.evaluation.weights.efficiency
      + scenario.evaluation.weights.professionalism;
    expect(sum).toBeCloseTo(1, 5);
    expect(problems.some(p => p.indexOf('renormalizing') !== -1)).toBe(true);
  });

  test('a scenario with no evaluation field stays null', () => {
    const AtcSim = loadRuntime();
    const { scenario } = AtcSim.ScenarioSchema.normalize({ id: 'test-no-eval' });
    expect(scenario.evaluation).toBeNull();
  });

  test('swaps inverted thresholds', () => {
    const AtcSim = loadRuntime();
    const { scenario, problems } = AtcSim.ScenarioSchema.normalize({
      id: 'test-thresholds',
      evaluation: { thresholds: { pass: 50, marginal: 90 } }
    });
    expect(scenario.evaluation.thresholds.pass).toBe(90);
    expect(scenario.evaluation.thresholds.marginal).toBe(50);
    expect(problems.some(p => p.indexOf('swapping') !== -1)).toBe(true);
  });
});
